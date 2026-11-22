import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import 'react-native-url-polyfill/auto';

import { getSupabase } from '@/lib/supabase';
import type { User } from '@/types/database';
import { isAdminRole } from '@/utils/profile';

import { fetchProfile } from './users';

export type OAuthProvider = 'google' | 'apple';

export type SocialSignInResult = 'success' | 'canceled' | 'redirecting';

export const OAUTH_PROVIDER_LABELS: Record<OAuthProvider, string> = {
  google: 'Google',
  apple: 'Apple',
};

/**
 * URL de retorno do OAuth.
 * - Web: /auth/callback no mesmo domínio (precisa estar na allowlist do Supabase).
 * - Nativo: deep link studiohelen://auth/callback (dev build) ou exp://... (Expo Go).
 */
export function getOAuthRedirectUrl(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return `${window.location.origin}/auth/callback`;
  }
  return Linking.createURL('auth/callback');
}

function parseCallbackUrl(url: string): {
  code: string | null;
  accessToken: string | null;
  refreshToken: string | null;
  errorDescription: string | null;
} {
  const parsed = new URL(url);
  const search = new URLSearchParams(parsed.search);
  const hash = new URLSearchParams(parsed.hash.replace(/^#/, ''));

  const get = (key: string) => search.get(key) ?? hash.get(key);

  return {
    code: get('code'),
    accessToken: get('access_token'),
    refreshToken: get('refresh_token'),
    errorDescription: get('error_description') ?? get('error'),
  };
}

/** Conclui a sessão a partir da URL de retorno (PKCE `code` ou tokens implícitos). */
export async function completeSessionFromUrl(url: string): Promise<void> {
  const supabase = getSupabase();
  const { code, accessToken, refreshToken, errorDescription } = parseCallbackUrl(url);

  if (errorDescription) {
    throw new Error(errorDescription);
  }

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) throw error;
    return;
  }

  if (accessToken && refreshToken) {
    const { error } = await supabase.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    });
    if (error) throw error;
    return;
  }

  throw new Error('Não foi possível concluir o login. Tente novamente.');
}

/** Lê erros devolvidos pelo provedor na URL de callback (usado na tela /auth/callback). */
export function getCallbackErrorFromUrl(url: string): string | null {
  try {
    return parseCallbackUrl(url).errorDescription;
  } catch {
    return null;
  }
}

export async function signInWithProvider(
  provider: OAuthProvider,
): Promise<SocialSignInResult> {
  const supabase = getSupabase();
  const redirectTo = getOAuthRedirectUrl();

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo, skipBrowserRedirect: true },
  });

  if (error) throw error;
  if (!data.url) throw new Error('Não foi possível iniciar o login social.');

  if (Platform.OS === 'web') {
    window.location.assign(data.url);
    return 'redirecting';
  }

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);

  if (result.type !== 'success' || !result.url) {
    return 'canceled';
  }

  await completeSessionFromUrl(result.url);
  return 'success';
}

/**
 * Login da administradora por e-mail/senha.
 * Valida o papel no banco e encerra a sessão se a conta não for admin.
 */
export async function signInAdminWithPassword(
  email: string,
  password: string,
): Promise<User> {
  const supabase = getSupabase();

  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });

  if (error) throw error;

  const profile = await fetchProfile(data.user.id);

  if (!profile) {
    await supabase.auth.signOut();
    throw new Error('Perfil não encontrado. Verifique se o banco foi configurado.');
  }

  if (!isAdminRole(profile.role)) {
    await supabase.auth.signOut();
    throw new Error('Esta conta não tem acesso ao painel da administradora.');
  }

  return profile;
}
