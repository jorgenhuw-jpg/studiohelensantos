const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
} as const;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      ...CORS_HEADERS,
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

function getBearerToken(req: Request): string | null {
  const authorization = req.headers.get('authorization');

  if (authorization) {
    const match = /^Bearer\s+(.+)$/i.exec(authorization.trim());
    return match?.[1]?.trim() ?? null;
  }

  return req.headers.get('x-cron-secret')?.trim() ?? null;
}

interface PushSubscriptionRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

interface PushPayload {
  title: string;
  body: string;
  url: string;
  tag: string;
}

interface SendResult {
  sent: number;
  removed: number;
  failed: number;
  lastError: string | null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Método não permitido.' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const VAPID_PUBLIC_KEY = Deno.env.get('VAPID_PUBLIC_KEY') ?? '';
  const VAPID_PRIVATE_KEY = Deno.env.get('VAPID_PRIVATE_KEY') ?? '';
  const VAPID_SUBJECT = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:contato@studiohelen.com';

  if (!supabaseUrl || !serviceRoleKey || !VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
    console.error('Configuração incompleta (Supabase ou VAPID).');
    return jsonResponse({ error: 'Configuração incompleta.' }, 500);
  }

  const body = (await req.json().catch(() => ({}))) as {
    mode?: string;
    appointmentId?: string;
  };

  const mode = body?.mode === 'test' ? 'test' : 'process';

  try {
    const { createClient } = await import('npm:@supabase/supabase-js@2.45.0');
    const webpushMod = await import('npm:web-push@3.6.7');
    const webpush = webpushMod.default ?? webpushMod;

    webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    async function sendToSubscriptions(
      subscriptions: PushSubscriptionRow[],
      payload: PushPayload,
    ): Promise<SendResult> {
      let sent = 0;
      let removed = 0;
      let failed = 0;
      let lastError: string | null = null;

      for (const sub of subscriptions) {
        try {
          await webpush.sendNotification(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            JSON.stringify(payload),
          );
          sent += 1;
        } catch (err) {
          const statusCode = (err as { statusCode?: number })?.statusCode;

          if (statusCode === 404 || statusCode === 410) {
            await supabase.from('push_subscriptions').delete().eq('id', sub.id);
            removed += 1;
          } else {
            failed += 1;
            lastError = (err as Error)?.message ?? `HTTP ${statusCode ?? '?'}`;
            console.error('push send failed', statusCode, lastError);
          }
        }
      }

      return { sent, removed, failed, lastError };
    }

    /* --------------------------------- test --------------------------------- */
    if (mode === 'test') {
      const token = getBearerToken(req);
      if (!token) return jsonResponse({ error: 'Não autorizado.' }, 401);

      const { data: authData, error: authError } = await supabase.auth.getUser(token);
      if (authError || !authData?.user) {
        return jsonResponse({ error: 'Não autorizado.' }, 401);
      }

      const { data: profile, error: profileError } = await supabase
        .from('users')
        .select('role')
        .eq('id', authData.user.id)
        .maybeSingle();

      if (profileError) {
        console.error('profile query failed', profileError);
        return jsonResponse({ error: 'Falha interna.' }, 500);
      }

      const role = (profile as { role?: string } | null)?.role;
      if (role !== 'admin' && role !== 'admin_manager') {
        return jsonResponse({ error: 'Apenas a administração pode testar.' }, 403);
      }

      const { data: subs, error: subsError } = await supabase
        .from('push_subscriptions')
        .select('id, user_id, endpoint, p256dh, auth')
        .eq('user_id', authData.user.id);

      if (subsError) {
        console.error('subscriptions query failed', subsError);
        return jsonResponse({ error: 'Falha interna.' }, 500);
      }

      const list = (subs ?? []) as PushSubscriptionRow[];

      if (list.length === 0) {
        return jsonResponse({
          ok: false,
          sent: 0,
          error: 'Nenhuma inscrição ativa. Ative as notificações neste aparelho primeiro.',
        });
      }

      const result = await sendToSubscriptions(list, {
        title: 'Teste de notificação',
        body: 'Se este aviso apareceu, as notificações estão funcionando neste aparelho.',
        url: '/admin/manager/notifications',
        tag: 'admin-push-test',
      });

      return jsonResponse({ ok: result.sent > 0, ...result });
    }

    /* ------------------------------- process -------------------------------- */
    const CRON_SECRET = Deno.env.get('CRON_SECRET') ?? '';
    if (!CRON_SECRET) {
      console.error('CRON_SECRET não configurado');
      return jsonResponse({ error: 'Configuração incompleta.' }, 500);
    }

    const providedToken = getBearerToken(req);
    if (!providedToken || !timingSafeEqual(providedToken, CRON_SECRET)) {
      return jsonResponse({ error: 'Não autorizado.' }, 401);
    }

    const appointmentId =
      typeof body?.appointmentId === 'string' && body.appointmentId.length > 0
        ? body.appointmentId
        : null;

    const { data: claimed, error: claimError } = await supabase.rpc(
      'claim_admin_notifications',
      {
        p_limit: appointmentId ? 1 : 20,
        p_appointment_id: appointmentId,
      },
    );

    if (claimError) {
      console.error('claim failed', claimError);
      return jsonResponse({ error: 'Falha ao reservar a fila.' }, 500);
    }

    const rows = (claimed ?? []) as { id: string; appointment_id: string }[];

    if (rows.length === 0) {
      return jsonResponse({ ok: true, processed: 0, sent: 0, failed: 0 });
    }

    const { data: admins, error: adminsError } = await supabase
      .from('users')
      .select('id')
      .in('role', ['admin', 'admin_manager']);

    if (adminsError) {
      console.error('admins query failed', adminsError);
      return jsonResponse({ error: 'Falha interna.' }, 500);
    }

    const adminIds = (admins ?? []).map((admin: { id: string }) => admin.id);

    const { data: allSubs, error: subsError } = adminIds.length > 0
      ? await supabase
          .from('push_subscriptions')
          .select('id, user_id, endpoint, p256dh, auth')
          .in('user_id', adminIds)
      : { data: [] as PushSubscriptionRow[], error: null };

    if (subsError) {
      console.error('subscriptions query failed', subsError);
      return jsonResponse({ error: 'Falha interna.' }, 500);
    }

    const subscriptions = (allSubs ?? []) as PushSubscriptionRow[];

    let sentTotal = 0;
    let failedTotal = 0;

    for (const row of rows) {
      const { data: appointment, error: appointmentError } = await supabase
        .from('appointments')
        .select('id, client_id, service_ids, start_time')
        .eq('id', row.appointment_id)
        .maybeSingle();

      if (appointmentError || !appointment) {
        if (appointmentError) console.error('appointment query failed', appointmentError);
        await supabase
          .from('admin_notifications')
          .update({
            status: 'failed',
            last_error: 'Agendamento não encontrado.',
            processed_at: new Date().toISOString(),
          })
          .eq('id', row.id);
        failedTotal += 1;
        continue;
      }

      const typed = appointment as {
        id: string;
        client_id: string;
        service_ids: string[] | null;
        start_time: string;
      };

      const { data: client } = await supabase
        .from('users')
        .select('name')
        .eq('id', typed.client_id)
        .maybeSingle();

      const serviceIds = typed.service_ids ?? [];
      const { data: services } = serviceIds.length > 0
        ? await supabase.from('services').select('id, name').in('id', serviceIds)
        : { data: [] as { id: string; name: string }[] };

      const serviceMap = new Map<string, string>(
        ((services ?? []) as { id: string; name: string }[]).map(
          (service) => [service.id, service.name] as const,
        ),
      );

      const serviceNames = serviceIds
        .map((id) => serviceMap.get(id))
        .filter(Boolean)
        .join(' + ');

      const start = new Date(typed.start_time);
      const dateLabel = start.toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        timeZone: 'America/Sao_Paulo',
      });
      const timeLabel = start.toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'America/Sao_Paulo',
      });
      const clientName = (client as { name?: string } | null)?.name?.trim() || 'Cliente';

      const result = await sendToSubscriptions(subscriptions, {
        title: 'Novo agendamento',
        body: `${clientName} · ${serviceNames || 'Atendimento'} · ${dateLabel} às ${timeLabel}`,
        url: '/admin',
        tag: `admin-appointment-${typed.id}`,
      });

      if (result.sent > 0) {
        sentTotal += result.sent;
        await supabase
          .from('admin_notifications')
          .update({
            status: 'sent',
            last_error:
              result.failed > 0
                ? result.lastError ?? 'Falha parcial em alguns aparelhos.'
                : null,
            processed_at: new Date().toISOString(),
          })
          .eq('id', row.id);
      } else {
        failedTotal += 1;
        const reason =
          subscriptions.length === 0
            ? 'Nenhuma inscrição de administrador ativa.'
            : result.lastError ?? 'Falha ao enviar.';

        await supabase
          .from('admin_notifications')
          .update({
            status: 'failed',
            last_error: reason,
            processed_at: new Date().toISOString(),
          })
          .eq('id', row.id);
      }
    }

    return jsonResponse({
      ok: true,
      processed: rows.length,
      sent: sentTotal,
      failed: failedTotal,
    });
  } catch (err) {
    console.error('function error', err);
    return jsonResponse({ error: 'Falha interna.' }, 500);
  }
});
