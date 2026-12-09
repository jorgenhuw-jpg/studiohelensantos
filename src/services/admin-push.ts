import { env } from '@/lib/env';
import { getSupabase } from '@/lib/supabase';
import {
  ensurePushSubscription,
  getMyPushSubscriptions,
  removePushSubscription,
} from '@/services/push';
import {
  getPushPermission,
  getVapidPublicKey,
  isPushSupported,
} from '@/utils/push';

export interface AdminPushState {
  supported: boolean;
  enabled: boolean;
}

/** Estado do Web Push neste aparelho para o perfil administrativo. */
export async function getAdminPushState(): Promise<AdminPushState> {
  if (!isPushSupported()) return { supported: false, enabled: false };

  const count = await getMyPushSubscriptions();
  return { supported: true, enabled: count > 0 };
}

/** Pede permissão e inscreve este aparelho nas notificações administrativas. */
export async function enableAdminPush(): Promise<void> {
  if (!isPushSupported()) {
    throw new Error('Este navegador não suporta notificações.');
  }

  if (!getVapidPublicKey()) {
    throw new Error('As notificações não estão configuradas neste ambiente.');
  }

  const ready = await ensurePushSubscription({ requestPermission: true });
  if (ready) return;

  const permission = getPushPermission();
  if (permission === 'denied') {
    throw new Error(
      'As notificações estão bloqueadas neste navegador. Libere no cadeado ao lado do endereço → Permissões → Notificações → Permitir e recarregue a página.',
    );
  }

  if (permission !== 'granted') {
    throw new Error(
      'A permissão de notificação não foi concedida. Toque em “Permitir” quando o navegador perguntar.',
    );
  }

  throw new Error('Não foi possível salvar a inscrição. Entre novamente e tente de novo.');
}

/** Remove a inscrição deste aparelho. */
export async function disableAdminPush(): Promise<void> {
  if (!isPushSupported()) return;

  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();

  if (subscription) {
    await removePushSubscription(subscription.endpoint);
    await subscription.unsubscribe();
  }
}

/** Envia uma notificação de teste apenas para os aparelhos do próprio usuário. */
export async function sendAdminPushTest(): Promise<number> {
  const supabase = getSupabase();
  const { data, error } = await supabase.auth.getSession();

  if (error) throw error;
  if (!data.session) throw new Error('Sua sessão expirou. Entre novamente.');

  const response = await fetch(`${env.supabaseUrl}/functions/v1/send-admin-push`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: env.supabaseAnonKey,
      Authorization: `Bearer ${data.session.access_token}`,
    },
    body: JSON.stringify({ mode: 'test' }),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    sent?: number;
    error?: string;
  };

  if (!response.ok) {
    throw new Error(payload.error ?? 'Não foi possível enviar o teste.');
  }

  return Number(payload.sent ?? 0);
}
