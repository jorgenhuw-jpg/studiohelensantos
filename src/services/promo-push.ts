import { env } from '@/lib/env';
import { getSupabase } from '@/lib/supabase';
import type { PromoCampaign } from '@/types/database';

export type { PromoCampaign };

export const PROMO_TITLE_MAX = 60;
export const PROMO_BODY_MAX = 180;
export const PROMO_URL = '/client/booking';

export interface PromoSendResult {
  ok: boolean;
  campaignId?: string;
  recipients?: number;
  sent: number;
  failed?: number;
  removed?: number;
  status?: string;
  error?: string;
}

export async function getPromoRecipientCount(): Promise<number> {
  const { data, error } = await getSupabase().rpc('count_promo_recipients');
  if (error) throw error;
  return Number(data ?? 0);
}

export interface PromoAudienceMember {
  id: string;
  name: string;
  whatsapp: string | null;
  pushActive: boolean;
  pushUpdatedAt: string | null;
}

/**
 * Lista todas as clientes e informa quais têm Web Push ativo.
 * A RLS de `push_subscriptions` só permite que a administração veja as linhas;
 * aqui selecionamos apenas `user_id`/`updated_at`, sem expor endpoints ou chaves.
 */
export async function listPromoAudience(): Promise<PromoAudienceMember[]> {
  const supabase = getSupabase();

  const [{ data: clients, error: clientsError }, { data: subscriptions, error: subscriptionsError }] =
    await Promise.all([
      supabase
        .from('users')
        .select('id, name, whatsapp')
        .eq('role', 'client')
        .order('name'),
      supabase.from('push_subscriptions').select('user_id, updated_at'),
    ]);

  if (clientsError) throw clientsError;
  if (subscriptionsError) throw subscriptionsError;

  const latestByUser = new Map<string, string>();
  for (const subscription of subscriptions ?? []) {
    const current = latestByUser.get(subscription.user_id);
    if (!current || subscription.updated_at > current) {
      latestByUser.set(subscription.user_id, subscription.updated_at);
    }
  }

  return (clients ?? []).map((client) => ({
    id: client.id,
    name: client.name,
    whatsapp: client.whatsapp ?? null,
    pushActive: latestByUser.has(client.id),
    pushUpdatedAt: latestByUser.get(client.id) ?? null,
  }));
}

export async function listPromoCampaigns(limit = 20): Promise<PromoCampaign[]> {
  const { data, error } = await getSupabase()
    .from('promo_campaigns')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw error;
  return (data ?? []) as PromoCampaign[];
}

async function callPromoFunction(payload: {
  mode: 'test' | 'send';
  title: string;
  body: string;
}): Promise<PromoSendResult> {
  const supabase = getSupabase();
  const { data, error } = await supabase.auth.getSession();

  if (error) throw error;
  if (!data.session) throw new Error('Sua sessão expirou. Entre novamente.');

  const request = (accessToken: string) =>
    fetch(`${env.supabaseUrl}/functions/v1/send-promo-push`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: env.supabaseAnonKey,
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    });

  let response = await request(data.session.access_token);

  if (response.status === 401) {
    // A sessão pode ter sido encerrada em outro aparelho (logout global).
    // Tenta renovar uma vez; se o refresh token também foi revogado, limpa a
    // sessão local para o app voltar à tela de login.
    const { data: refreshed } = await supabase.auth.refreshSession();
    if (refreshed.session) {
      response = await request(refreshed.session.access_token);
    }
  }

  if (response.status === 401) {
    await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
    throw new Error('Sua sessão expirou. Entre novamente.');
  }

  const result = (await response.json().catch(() => ({}))) as PromoSendResult & {
    error?: string;
  };

  if (!response.ok || result.error) {
    throw new Error(result.error ?? 'Não foi possível enviar a promoção.');
  }

  return result;
}

export async function sendPromoTest(title: string, body: string): Promise<number> {
  const result = await callPromoFunction({ mode: 'test', title, body });
  return Number(result.sent ?? 0);
}

export async function sendPromoCampaign(title: string, body: string): Promise<PromoSendResult> {
  return callPromoFunction({ mode: 'send', title, body });
}
