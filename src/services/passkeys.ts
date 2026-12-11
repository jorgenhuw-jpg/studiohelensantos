import { Platform } from 'react-native';

import { getSupabase } from '@/lib/supabase';
import { markFreshLogin } from '@/lib/session-fresh';

/**
 * Passkeys (WebAuthn) — login sem senha no PWA.
 *
 * Só funciona no navegador (Chrome Android, Safari iOS 16.4+, etc.) em contexto
 * seguro (HTTPS ou localhost). No app nativo, o desbloqueio é feito pela
 * biometria local (`src/services/biometrics.ts`).
 */

export interface PasskeySummary {
  id: string;
  friendlyName: string;
  createdAt: string;
  lastUsedAt: string | null;
}

export function isPasskeySupported(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  if (!window.isSecureContext) return false;

  return typeof window.PublicKeyCredential !== 'undefined';
}

/** Indica se o aparelho tem autenticador de plataforma (digital/rosto/PIN). */
export async function isPlatformAuthenticatorAvailable(): Promise<boolean> {
  if (!isPasskeySupported()) return false;

  try {
    const method = window.PublicKeyCredential
      ?.isUserVerifyingPlatformAuthenticatorAvailable;

    return method ? await method.call(window.PublicKeyCredential) : false;
  } catch {
    return false;
  }
}

function ensureSupported(): void {
  if (!isPasskeySupported()) {
    throw new Error(
      'Este navegador não suporta chaves de acesso. Use Chrome no Android ou Safari no iPhone com o app instalado.',
    );
  }
}

export async function registerPasskey(): Promise<PasskeySummary> {
  ensureSupported();

  const { data, error } = await getSupabase().auth.registerPasskey();
  if (error) throw error;
  if (!data) throw new Error('Não foi possível cadastrar a chave de acesso.');

  return {
    id: data.id,
    friendlyName: data.friendly_name?.trim() || 'Chave de acesso',
    createdAt: data.created_at,
    lastUsedAt: null,
  };
}

export async function signInWithPasskey(captchaToken?: string): Promise<void> {
  ensureSupported();

  const { data, error } = await getSupabase().auth.signInWithPasskey(
    captchaToken ? { options: { captchaToken } } : undefined,
  );
  if (error) throw error;
  if (!data.session) {
    throw new Error('Não foi possível entrar com a chave de acesso.');
  }

  markFreshLogin();
}

export async function listPasskeys(): Promise<PasskeySummary[]> {
  ensureSupported();

  const { data, error } = await getSupabase().auth.passkey.list();
  if (error) throw error;

  return (data ?? []).map((passkey) => ({
    id: passkey.id,
    friendlyName: passkey.friendly_name?.trim() || 'Chave de acesso',
    createdAt: passkey.created_at,
    lastUsedAt: passkey.last_used_at ?? null,
  }));
}

export async function deletePasskey(passkeyId: string): Promise<void> {
  ensureSupported();

  const { error } = await getSupabase().auth.passkey.delete({ passkeyId });
  if (error) throw error;
}
