const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
} as const;

const MAX_TITLE = 60;
const MAX_BODY = 180;
const DEFAULT_URL = '/client/booking';
const MIN_INTERVAL_MS = 2 * 60 * 1000;
const MAX_PER_DAY = 5;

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

function getBearerToken(req: Request): string | null {
  const authorization = req.headers.get('authorization');
  if (!authorization) return null;
  const match = /^Bearer\s+(.+)$/i.exec(authorization.trim());
  return match?.[1]?.trim() ?? null;
}

function normalizeText(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, max);
}

interface PushSubscriptionRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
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
    title?: string;
    body?: string;
    url?: string;
  };

  const mode = body?.mode === 'test' ? 'test' : 'send';
  const title = normalizeText(body?.title, MAX_TITLE);
  const message = normalizeText(body?.body, MAX_BODY);
  // Link fixo por segurança (evita phishing). A decisão do produto foi /client/booking.
  const url = DEFAULT_URL;

  try {
    const { createClient } = await import('npm:@supabase/supabase-js@2.45.0');
    const webpushMod = await import('npm:web-push@3.6.7');
    const webpush = webpushMod.default ?? webpushMod;

    webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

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
      return jsonResponse({ error: 'Apenas a administração pode enviar promoções.' }, 403);
    }

    async function sendToSubscriptions(
      subscriptions: PushSubscriptionRow[],
      payload: { title: string; body: string; url: string; tag: string },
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
            // Registra status e motivo devolvidos pelo provedor para facilitar o
            // diagnóstico (ex.: 403 VapidPkHashMismatch) sem expor o endpoint.
            const rawBody = (err as { body?: unknown })?.body;
            const bodyText = typeof rawBody === 'string' ? rawBody.trim() : '';
            const message = (err as Error)?.message ?? '';
            const detail = [
              statusCode ? `HTTP ${statusCode}` : '',
              message,
              bodyText ? bodyText.slice(0, 200) : '',
            ]
              .filter(Boolean)
              .join(' · ');
            lastError = (detail || `HTTP ${statusCode ?? '?'}`).slice(0, 500);
            console.error('push send failed', statusCode, lastError);
          }
        }
      }

      return { sent, removed, failed, lastError };
    }

    if (!title || !message) {
      return jsonResponse({ error: 'Preencha o título e a mensagem da promoção.' }, 400);
    }

    /* --------------------------------- test --------------------------------- */
    if (mode === 'test') {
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
        title,
        body: message,
        url,
        tag: 'promo-test',
      });

      return jsonResponse({ ok: result.sent > 0, ...result });
    }

    /* --------------------------------- send --------------------------------- */
    const now = new Date();
    const twoMinAgo = new Date(now.getTime() - MIN_INTERVAL_MS).toISOString();
    const dayStart = new Date(Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate(),
      0, 0, 0, 0,
    )).toISOString();

    const { count: recentCount, error: recentError } = await supabase
      .from('promo_campaigns')
      .select('id', { count: 'exact', head: true })
      .eq('created_by', authData.user.id)
      .gte('created_at', twoMinAgo);

    if (recentError) {
      console.error('rate limit query failed', recentError);
      return jsonResponse({ error: 'Falha interna.' }, 500);
    }

    if ((recentCount ?? 0) > 0) {
      return jsonResponse({
        error: 'Aguarde 2 minutos antes de enviar outra promoção.',
      }, 429);
    }

    const { count: dayCount, error: dayError } = await supabase
      .from('promo_campaigns')
      .select('id', { count: 'exact', head: true })
      .eq('created_by', authData.user.id)
      .gte('created_at', dayStart);

    if (dayError) {
      console.error('daily limit query failed', dayError);
      return jsonResponse({ error: 'Falha interna.' }, 500);
    }

    if ((dayCount ?? 0) >= MAX_PER_DAY) {
      return jsonResponse({
        error: 'Limite diário atingido (5 promoções por dia). Tente novamente amanhã.',
      }, 429);
    }

    const { data: campaign, error: campaignError } = await supabase
      .from('promo_campaigns')
      .insert({
        created_by: authData.user.id,
        title,
        body: message,
        url,
        status: 'sending',
      })
      .select('id')
      .single();

    if (campaignError || !campaign) {
      console.error('campaign insert failed', campaignError);
      return jsonResponse({ error: 'Não foi possível registrar a campanha.' }, 500);
    }

    const campaignId = (campaign as { id: string }).id;

    const { data: clients, error: clientsError } = await supabase
      .from('users')
      .select('id')
      .eq('role', 'client');

    if (clientsError) {
      console.error('clients query failed', clientsError);
      await supabase.from('promo_campaigns').update({
        status: 'failed',
        last_error: 'Falha ao consultar clientes.',
        completed_at: new Date().toISOString(),
      }).eq('id', campaignId);
      return jsonResponse({ error: 'Falha interna.' }, 500);
    }

    const clientIds = (clients ?? []).map((client: { id: string }) => client.id);

    const { data: subs, error: subsError } = clientIds.length > 0
      ? await supabase
          .from('push_subscriptions')
          .select('id, user_id, endpoint, p256dh, auth')
          .in('user_id', clientIds)
      : { data: [] as PushSubscriptionRow[], error: null };

    if (subsError) {
      console.error('subscriptions query failed', subsError);
      await supabase.from('promo_campaigns').update({
        status: 'failed',
        last_error: 'Falha ao consultar inscrições.',
        completed_at: new Date().toISOString(),
      }).eq('id', campaignId);
      return jsonResponse({ error: 'Falha interna.' }, 500);
    }

    const subscriptions = (subs ?? []) as PushSubscriptionRow[];

    if (subscriptions.length === 0) {
      await supabase.from('promo_campaigns').update({
        status: 'failed',
        recipients: 0,
        last_error: 'Nenhuma cliente com notificações ativas.',
        completed_at: new Date().toISOString(),
      }).eq('id', campaignId);
      return jsonResponse({
        ok: false,
        error: 'Nenhuma cliente com notificações ativas no momento.',
        campaignId,
      }, 400);
    }

    const result = await sendToSubscriptions(subscriptions, {
      title,
      body: message,
      url,
      tag: `promo-${campaignId}`,
    });

    const status = result.sent > 0 && result.failed === 0
      ? 'sent'
      : result.sent > 0
        ? 'partial'
        : 'failed';

    const lastError = result.sent > 0
      ? (result.failed > 0 ? (result.lastError ?? 'Falha parcial em alguns aparelhos.') : null)
      : (result.lastError ?? 'Nenhum envio confirmado.');

    await supabase.from('promo_campaigns').update({
      status,
      recipients: subscriptions.length,
      sent: result.sent,
      failed: result.failed,
      removed: result.removed,
      last_error: lastError,
      completed_at: new Date().toISOString(),
    }).eq('id', campaignId);

    return jsonResponse({
      ok: result.sent > 0,
      campaignId,
      recipients: subscriptions.length,
      ...result,
      status,
    });
  } catch (err) {
    console.error('function error', err);
    return jsonResponse({ error: 'Falha interna.' }, 500);
  }
});
