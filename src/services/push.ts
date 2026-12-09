import { getSupabase } from '@/lib/supabase';
import {
  getPushPermission,
  getVapidPublicKey,
  isPushSupported,
  requestPushPermission,
  urlBase64ToUint8Array,
  usesCurrentVapidKey,
} from '@/utils/push';

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;

  try {
    return await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  } catch {
    return null;
  }
}

export async function subscribeToPush(
  registration: ServiceWorkerRegistration,
): Promise<PushSubscriptionJSON | null> {
  const publicKey = getVapidPublicKey();
  if (!publicKey) return null;

  try {
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey) as unknown as BufferSource,
    });

    return subscription.toJSON();
  } catch {
    return null;
  }
}

export async function savePushSubscription(subscription: PushSubscriptionJSON): Promise<void> {
  const user = (await getSupabase().auth.getUser()).data.user;
  if (!user || !subscription.endpoint || !subscription.keys?.p256dh || !subscription.keys?.auth) {
    throw new Error('Inscrição de notificação inválida.');
  }

  const { error } = await getSupabase().rpc('save_push_subscription', {
    p_endpoint: subscription.endpoint,
    p_p256dh: subscription.keys.p256dh,
    p_auth: subscription.keys.auth,
    p_user_agent: typeof navigator !== 'undefined' ? navigator.userAgent : null,
  });

  if (error) throw error;
}

export async function removePushSubscription(endpoint: string): Promise<void> {
  await getSupabase().from('push_subscriptions').delete().eq('endpoint', endpoint);
}

export async function getMyPushSubscriptions(): Promise<number> {
  const user = (await getSupabase().auth.getUser()).data.user;
  if (!user) return 0;

  const { count } = await getSupabase()
    .from('push_subscriptions')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id);

  return count ?? 0;
}

/** Confere se este aparelho já está salvo no banco para o usuário atual. */
export async function hasPushSubscription(endpoint: string): Promise<boolean> {
  const user = (await getSupabase().auth.getUser()).data.user;
  if (!user) return false;

  const { count } = await getSupabase()
    .from('push_subscriptions')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .eq('endpoint', endpoint);

  return (count ?? 0) > 0;
}

export interface EnsurePushOptions {
  /** Pede permissão ao usuário quando ela ainda não foi decidida. */
  requestPermission?: boolean;
}

/**
 * Garante que este aparelho tenha uma inscrição de push válida e salva no
 * banco. Renova automaticamente a inscrição quando a chave VAPID mudou
 * (rotação), evitando envios com 403.
 *
 * Retorna `true` quando há permissão concedida e a inscrição está salva.
 */
export async function ensurePushSubscription(
  options: EnsurePushOptions = {},
): Promise<boolean> {
  if (!isPushSupported()) return false;

  const publicKey = getVapidPublicKey();
  if (!publicKey) return false;

  let permission = getPushPermission();
  if (permission === 'default' && options.requestPermission) {
    permission = await requestPushPermission();
  }
  if (permission !== 'granted') return false;

  const registration = await registerServiceWorker();
  if (!registration) return false;

  let subscription = await registration.pushManager.getSubscription();

  if (subscription && !usesCurrentVapidKey(subscription)) {
    // A chave VAPID mudou (rotação). Descarta a inscrição antiga (local e no
    // banco) para o envio não falhar com 403; a nova é criada logo abaixo.
    await removePushSubscription(subscription.endpoint);
    await subscription.unsubscribe();
    subscription = null;
  }

  if (subscription && (await hasPushSubscription(subscription.endpoint))) {
    return true;
  }

  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey) as unknown as BufferSource,
    });
  }

  await savePushSubscription(subscription.toJSON());
  return hasPushSubscription(subscription.endpoint);
}
