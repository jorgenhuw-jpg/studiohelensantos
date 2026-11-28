function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

/** Comparação estável o bastante para não vazar o segredo por tempo de resposta. */
function timingSafeEqual(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  const max = Math.max(a.length, b.length);

  for (let i = 0; i < max; i += 1) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }

  return diff === 0;
}

/** Aceita `Authorization: Bearer` (preferencial) e `x-cron-secret` (legado). */
function getCronToken(req: Request): string | null {
  const authorization = req.headers.get('authorization');

  if (authorization) {
    const match = /^Bearer\s+(.+)$/i.exec(authorization.trim());
    return match?.[1]?.trim() ?? null;
  }

  return req.headers.get('x-cron-secret')?.trim() ?? null;
}

/** Limite em memória por IP, por instância da Edge Function. */
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_PER_IP = 10;
const rateHits = new Map<string, number[]>();

function clientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0]?.trim() || 'desconhecido';
  return req.headers.get('x-real-ip')?.trim() || 'desconhecido';
}

function consumeRateSlot(req: Request): boolean {
  const now = Date.now();

  if (rateHits.size > 500) {
    for (const [key, values] of rateHits) {
      if (!values.some((timestamp) => now - timestamp < RATE_WINDOW_MS)) {
        rateHits.delete(key);
      }
    }
  }

  const key = clientIp(req);
  const recent = (rateHits.get(key) ?? []).filter(
    (timestamp) => now - timestamp < RATE_WINDOW_MS,
  );

  if (recent.length >= RATE_MAX_PER_IP) {
    rateHits.set(key, recent);
    return false;
  }

  recent.push(now);
  rateHits.set(key, recent);
  return true;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Método não permitido.' }, 405);
  }

  const CRON_SECRET = Deno.env.get('CRON_SECRET') ?? '';
  if (!CRON_SECRET) {
    console.error('CRON_SECRET não configurado');
    return jsonResponse({ error: 'Configuração incompleta.' }, 500);
  }

  const providedToken = getCronToken(req);
  if (!providedToken || !timingSafeEqual(providedToken, CRON_SECRET)) {
    return jsonResponse({ error: 'Não autorizado.' }, 401);
  }

  if (!consumeRateSlot(req)) {
    return jsonResponse({ error: 'Muitas requisições. Tente novamente mais tarde.' }, 429);
  }

  const VAPID_PUBLIC_KEY = Deno.env.get('VAPID_PUBLIC_KEY') ?? '';
  const VAPID_PRIVATE_KEY = Deno.env.get('VAPID_PRIVATE_KEY') ?? '';
  const VAPID_SUBJECT = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:contato@studiohelen.com';

  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
    return jsonResponse({ error: 'Configuração incompleta.' }, 500);
  }

  try {
    const { createClient } = await import('npm:@supabase/supabase-js@2.45.0');
    const webpushMod = await import('npm:web-push@3.6.7');
    const webpush = webpushMod.default ?? webpushMod;

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse({ error: 'Configuração incompleta.' }, 500);
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

    const now = new Date();

    function windowFor(kind: '24h' | '2h'): { from: string; to: string } {
      const hours = kind === '24h' ? 24 : 2;
      const halfWindow = kind === '24h' ? 1 : 0.5;
      const center = new Date(now.getTime() + hours * 3600_000);
      const from = new Date(center.getTime() - halfWindow * 3600_000);
      const to = new Date(center.getTime() + halfWindow * 3600_000);
      return { from: from.toISOString(), to: to.toISOString() };
    }

    async function processKind(kind: '24h' | '2h') {
      const column = kind === '24h' ? 'reminder_24h_sent_at' : 'reminder_2h_sent_at';
      const { from, to } = windowFor(kind);

      const { data: appointments, error } = await supabase
        .from('appointments')
        .select('id, client_id, service_ids, start_time, status, reminder_24h_sent_at, reminder_2h_sent_at')
        .in('status', ['scheduled', 'confirmed'])
        .gte('start_time', from)
        .lt('start_time', to)
        .is(column, null);

      if (error) {
        console.error('query appointments failed', error);
        return { sent: 0, removed: 0, appointments: 0, error: 'Falha ao consultar agendamentos.' };
      }

      const rows = (appointments ?? []) as any[];
      if (rows.length === 0) return { sent: 0, removed: 0, appointments: 0 };

      const clientIds = Array.from(new Set(rows.map((r: any) => r.client_id)));
      const serviceIds = Array.from(new Set(rows.flatMap((r: any) => r.service_ids ?? [])));

      const clientsRes = await supabase.from('users').select('id, name').in('id', clientIds);
      const servicesRes = serviceIds.length > 0
        ? await supabase.from('services').select('id, name').in('id', serviceIds)
        : { data: [] as any[] };
      const subsRes = await supabase.from('push_subscriptions').select('id, user_id, endpoint, p256dh, auth').in('user_id', clientIds);

      const clients = clientsRes.data ?? [];
      const services = (servicesRes as { data: any[] | null }).data ?? [];
      const subscriptions = subsRes.data ?? [];

      const clientMap = new Map(clients.map((c: any) => [c.id, c]));
      const serviceMap = new Map(services.map((s: any) => [s.id, s]));
      const subsByUser = new Map<string, any[]>();
      for (const s of subscriptions as any[]) {
        const list = subsByUser.get(s.user_id) ?? [];
        list.push(s);
        subsByUser.set(s.user_id, list);
      }

      let sent = 0;
      let removed = 0;

      for (const appointment of rows) {
        const serviceNames = (appointment.service_ids ?? [])
          .map((id: string) => serviceMap.get(id)?.name)
          .filter(Boolean)
          .join(' + ');

        const start = new Date(appointment.start_time);
        const timeLabel = start.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
        const dateLabel = start.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' });

        const title = kind === '24h' ? 'Lembrete: atendimento amanhã' : 'Seu atendimento é em 2 horas';
        const bodyText = `${serviceNames || 'Seu atendimento'} · ${dateLabel} às ${timeLabel}.`;
        const tag = `appointment-${appointment.id}-${kind}`;

        const userSubs = subsByUser.get(appointment.client_id) ?? [];

        for (const sub of userSubs) {
          try {
            await webpush.sendNotification(
              { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
              JSON.stringify({ title, body: bodyText, url: '/', tag }),
            );
            sent += 1;
          } catch (err) {
            const statusCode = (err as { statusCode?: number })?.statusCode;
            if (statusCode === 404 || statusCode === 410) {
              await supabase.from('push_subscriptions').delete().eq('id', sub.id);
              removed += 1;
            } else {
              console.error('push send failed', statusCode, (err as Error)?.message);
            }
          }
        }

        await supabase
          .from('appointments')
          .update({ [column]: new Date().toISOString() })
          .eq('id', appointment.id);
      }

      return { sent, removed, appointments: rows.length };
    }

    const result24h = await processKind('24h');
    const result2h = await processKind('2h');

    return jsonResponse({
      ok: true,
      now: now.toISOString(),
      reminders24h: result24h,
      reminders2h: result2h,
    });
  } catch (err) {
    console.error('function error', err);
    return jsonResponse({ error: 'Falha interna.' }, 500);
  }
});
