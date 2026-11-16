// Supabase Edge Function: envia lembretes de push 24h e 2h antes do atendimento.
// Deploy: supabase functions deploy send-reminders
// Secrets necessários (configurados no projeto Supabase):
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT
//   CRON_SECRET (compartilhado com o agendador)
// SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY são fornecidos automaticamente.

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
import webpush from 'https://esm.sh/web-push@3.6.7';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const VAPID_PUBLIC_KEY = Deno.env.get('VAPID_PUBLIC_KEY') ?? '';
const VAPID_PRIVATE_KEY = Deno.env.get('VAPID_PRIVATE_KEY') ?? '';
const VAPID_SUBJECT = Deno.env.get('VAPID_SUBJECT') ?? 'mailto:contato@studiohelen.com';
const CRON_SECRET = Deno.env.get('CRON_SECRET') ?? '';

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) {
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
}

type ReminderKind = '24h' | '2h';

interface AppointmentRow {
  id: string;
  client_id: string;
  service_ids: string[];
  start_time: string;
  status: string;
  reminder_24h_sent_at: string | null;
  reminder_2h_sent_at: string | null;
}

interface PushSubscriptionRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

interface ServiceRow {
  id: string;
  name: string;
}

function windowFor(kind: ReminderKind, now: Date): { from: string; to: string } {
  const hours = kind === '24h' ? 24 : 2;
  const halfWindow = kind === '24h' ? 1 : 0.5;
  const center = new Date(now.getTime() + hours * 3600_000);
  const from = new Date(center.getTime() - halfWindow * 3600_000);
  const to = new Date(center.getTime() + halfWindow * 3600_000);
  return { from: from.toISOString(), to: to.toISOString() };
}

async function sendToSubscription(
  subscription: PushSubscriptionRow,
  payload: { title: string; body: string; url: string; tag: string },
): Promise<'sent' | 'gone' | 'failed'> {
  try {
    await webpush.sendNotification(
      {
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.p256dh, auth: subscription.auth },
      },
      JSON.stringify(payload),
    );
    return 'sent';
  } catch (error) {
    const statusCode = (error as { statusCode?: number })?.statusCode;
    if (statusCode === 404 || statusCode === 410) return 'gone';
    console.error('push send failed', statusCode, (error as Error)?.message);
    return 'failed';
  }
}

async function processKind(kind: ReminderKind, now: Date): Promise<{ sent: number; removed: number; appointments: number }> {
  const column = kind === '24h' ? 'reminder_24h_sent_at' : 'reminder_2h_sent_at';
  const { from, to } = windowFor(kind, now);

  const { data: appointments, error } = await supabase
    .from('appointments')
    .select('id, client_id, service_ids, start_time, status, reminder_24h_sent_at, reminder_2h_sent_at')
    .in('status', ['scheduled', 'confirmed'])
    .gte('start_time', from)
    .lt('start_time', to)
    .is(column, null);

  if (error) {
    console.error('query appointments failed', error);
    return { sent: 0, removed: 0, appointments: 0 };
  }

  const rows = (appointments ?? []) as AppointmentRow[];
  if (rows.length === 0) return { sent: 0, removed: 0, appointments: 0 };

  const clientIds = Array.from(new Set(rows.map((row) => row.client_id)));
  const serviceIds = Array.from(new Set(rows.flatMap((row) => row.service_ids)));

  const [{ data: clients }, { data: services }, { data: subscriptions }] = await Promise.all([
    supabase.from('users').select('id, name').in('id', clientIds),
    supabase.from('services').select('id, name').in('id', serviceIds),
    supabase.from('push_subscriptions').select('id, user_id, endpoint, p256dh, auth').in('user_id', clientIds),
  ]);

  const clientMap = new Map((clients ?? []).map((client: { id: string; name: string }) => [client.id, client]));
  const serviceMap = new Map((services ?? []).map((service: ServiceRow) => [service.id, service]));
  const subscriptionsByUser = new Map<string, PushSubscriptionRow[]>();
  for (const subscription of (subscriptions ?? []) as PushSubscriptionRow[]) {
    const list = subscriptionsByUser.get(subscription.user_id) ?? [];
    list.push(subscription);
    subscriptionsByUser.set(subscription.user_id, list);
  }

  let sent = 0;
  let removed = 0;

  for (const appointment of rows) {
    const client = clientMap.get(appointment.client_id);
    const serviceNames = appointment.service_ids
      .map((id) => serviceMap.get(id)?.name)
      .filter(Boolean)
      .join(' + ');

    const start = new Date(appointment.start_time);
    const timeLabel = start.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
    const dateLabel = start.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' });

    const title = kind === '24h' ? 'Lembrete: atendimento amanhã' : 'Seu atendimento é em 2 horas';
    const body = `${serviceNames || 'Seu atendimento'} · ${dateLabel} às ${timeLabel}.`;
    const tag = `appointment-${appointment.id}-${kind}`;

    const userSubscriptions = subscriptionsByUser.get(appointment.client_id) ?? [];

    for (const subscription of userSubscriptions) {
      const result = await sendToSubscription(subscription, {
        title,
        body,
        url: '/',
        tag,
      });

      if (result === 'sent') sent += 1;
      if (result === 'gone') {
        await supabase.from('push_subscriptions').delete().eq('id', subscription.id);
        removed += 1;
      }
    }

    await supabase
      .from('appointments')
      .update({ [column]: new Date().toISOString() })
      .eq('id', appointment.id);
  }

  return { sent, removed, appointments: rows.length };
}

serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  if (CRON_SECRET) {
    const provided = req.headers.get('x-cron-secret');
    if (provided !== CRON_SECRET) {
      return new Response('Unauthorized', { status: 401 });
    }
  }

  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
    return new Response(JSON.stringify({ error: 'VAPID keys not configured' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const now = new Date();
  const result24h = await processKind('24h', now);
  const result2h = await processKind('2h', now);

  return new Response(
    JSON.stringify({
      ok: true,
      now: now.toISOString(),
      reminders24h: result24h,
      reminders2h: result2h,
    }),
    { headers: { 'Content-Type': 'application/json' } },
  );
});
