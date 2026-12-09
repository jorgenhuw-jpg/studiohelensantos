/**
 * Utilitários de Web Push (Etapa 6).
 *
 * O envio real dos lembretes é feito por uma Edge Function (Etapa 7); aqui
 * cuidamos apenas da inscrição do navegador e do armazenamento no Supabase.
 */

export function isPushSupported(): boolean {
  if (typeof window === 'undefined') return false;

  return (
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export function getVapidPublicKey(): string {
  return process.env.EXPO_PUBLIC_VAPID_PUBLIC_KEY ?? '';
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');

  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);

  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }

  return outputArray;
}

export type PushPermission = 'granted' | 'denied' | 'default' | 'unsupported';

/** Confere se a inscrição existente usa a chave VAPID atual do ambiente. */
export function usesCurrentVapidKey(subscription: PushSubscription): boolean {
  const publicKey = getVapidPublicKey();
  if (!publicKey) return false;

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

export function getPushPermission(): PushPermission {
  if (!isPushSupported()) return 'unsupported';
  return Notification.permission as PushPermission;
}

export async function requestPushPermission(): Promise<PushPermission> {
  if (!isPushSupported()) return 'unsupported';
  const result = await Notification.requestPermission();
  return result as PushPermission;
}
