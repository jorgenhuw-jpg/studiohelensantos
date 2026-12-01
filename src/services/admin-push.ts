import { env } from '@/lib/env';
import { getSupabase } from '@/lib/supabase';
import {
  getMyPushSubscriptions,
  registerServiceWorker,
  removePushSubscription,
  savePushSubscription,
} from '@/services/push';
import {
  getVapidPublicKey,
  isPushSupported,
  requestPushPermission,
  urlBase64ToUint8Array,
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

/** Confere se a inscrição existente usa a chave VAPID atual do ambiente. */
function usesCurrentVapidKey(subscription: PushSubscription, publicKey: string): boolean {
  const serverKey = subscription.options?.applicationServerKey;
  if (!serverKey) return false;

  const expected = urlBase64ToUint8Array(publicKey);
  const actual = new Uint8Array(serverKey);

  if (actual.length !== expected.length) return false;

  for (let i = 0; i < actual.length; i += 1) {
    if (actual[i] !== expected[i]) return false;
  }

  return true;
}

/** Pede permissão e inscreve este aparelho nas notificações administrativas. */
export async function enableAdminPush(): Promise<void> {
  if (!isPushSupported()) {
    throw new Error('Este navegador não suporta notificações.');
  }

  const publicKey = getVapidPublicKey();
  if (!publicKey) {
    throw new Error('As notificações não estão configuradas neste ambiente.');
  }

  const permission = await requestPushPermission();
  if (permission !== 'granted') {
    throw new Error(
      permission === 'denied'
        ? 'As notificações estão bloqueadas neste navegador. Libere no cadeado ao lado do endereço → Permissões → Notificações → Permitir e recarregue a página.'
        : 'A permissão de notificação não foi concedida. Toque em “Permitir” quando o navegador perguntar.',
    );
  }

  const registration = await registerServiceWorker();
  if (!registration) {
    throw new Error('Não foi possível registrar o service worker.');
  }

  const existing = await registration.pushManager.getSubscription();

  if (existing && !usesCurrentVapidKey(existing, publicKey)) {
    // A chave VAPID mudou (rotação). Descarta a inscrição antiga para o envio
    // não falhar com 403.
    await existing.unsubscribe();
  }

  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey) as unknown as BufferSource,
    }));

  await savePushSubscription(subscription.toJSON());

  const count = await getMyPushSubscriptions();
  if (count === 0) {
    throw new Error('Não foi possível salvar a inscrição. Entre novamente e tente de novo.');
  }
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
