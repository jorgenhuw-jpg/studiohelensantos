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

  const response = await fetch(`${env.supabaseUrl}/functions/v1/send-promo-push`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: env.supabaseAnonKey,
      Authorization: `Bearer ${data.session.access_token}`,
    },
    body: JSON.stringify(payload),
  });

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
