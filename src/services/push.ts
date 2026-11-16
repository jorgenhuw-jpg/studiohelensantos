import { getSupabase } from '@/lib/supabase';
import type { PushSubscriptionInsert } from '@/types/database';
import { getVapidPublicKey, urlBase64ToUint8Array } from '@/utils/push';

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
    return;
  }

  const payload: PushSubscriptionInsert = {
    user_id: user.id,
    endpoint: subscription.endpoint,
    p256dh: subscription.keys.p256dh,
    auth: subscription.keys.auth,
    user_agent: typeof navigator !== 'undefined' ? navigator.userAgent : null,
  };

  await getSupabase()
    .from('push_subscriptions')
    .upsert(payload, { onConflict: 'endpoint' });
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
