import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import 'react-native-url-polyfill/auto';

import { getSupabase } from '@/lib/supabase';
import { clearFreshLogin, markFreshLogin } from '@/lib/session-fresh';
import type { User } from '@/types/database';
import { isAdminRole } from '@/utils/profile';

import { fetchProfile } from './users';

export type SocialSignInResult = 'success' | 'canceled' | 'redirecting';

/**
 * Resfriamento local para tentativas de senha no mesmo navegador.
 * Não substitui o rate limit do Supabase Auth — apenas evita disparos repetidos
 * por clique duplo/erro de digitação.
 */
const PASSWORD_WINDOW_MS = 60_000;
const PASSWORD_MAX_ATTEMPTS = 8;
const passwordAttempts = new Map<string, number[]>();

function consumePasswordAttempt(email: string): boolean {
  const now = Date.now();
  const recent = (passwordAttempts.get(email) ?? []).filter(
    (timestamp) => now - timestamp < PASSWORD_WINDOW_MS,
  );

  if (recent.length >= PASSWORD_MAX_ATTEMPTS) {
    passwordAttempts.set(email, recent);
    return false;
  }

  recent.push(now);
  passwordAttempts.set(email, recent);
  return true;
}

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

const CALLBACK_ERROR = 'Não foi possível concluir o login. Tente novamente.';

interface CallbackParams {
  code: string | null;
  /** Erro do provedor ou tokens implícitos/antigos na URL: nunca aceitamos. */
  invalid: boolean;
}

function parseCallbackUrl(url: string): CallbackParams {
  const parsed = new URL(url);
  const search = new URLSearchParams(parsed.search);
  const hash = new URLSearchParams(parsed.hash.replace(/^#/, ''));

  const get = (key: string) => search.get(key) ?? hash.get(key);

  return {
    code: get('code'),
    invalid: Boolean(
      get('error') ||
        get('error_description') ||
        get('access_token') ||
        get('refresh_token'),
    ),
  };
}

/** Remove code/erro/tokens da barra de endereço e do histórico do navegador. */
export function clearCallbackUrl(): void {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;

  try {
    window.history.replaceState(null, '', window.location.pathname);
  } catch {
    // Ambientes sem History API apenas ignoram a limpeza.
  }
}

/** Conclui a sessão somente com o `code` do fluxo PKCE. */
export async function completeSessionFromUrl(url: string): Promise<void> {
  const { code, invalid } = parseCallbackUrl(url);

  if (invalid || !code) {
    throw new Error(CALLBACK_ERROR);
  }

  const { error } = await getSupabase().auth.exchangeCodeForSession(code);
  if (error) {
    throw new Error(CALLBACK_ERROR);
  }

  markFreshLogin();
}

/** Retorna uma mensagem genérica quando o provedor devolve erro na URL. */
export function getCallbackErrorFromUrl(url: string): string | null {
  try {
    return parseCallbackUrl(url).invalid ? CALLBACK_ERROR : null;
  } catch {
    return null;
  }
}

export async function signInWithGoogle(): Promise<SocialSignInResult> {
  const supabase = getSupabase();
  const redirectTo = getOAuthRedirectUrl();

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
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
  captchaToken?: string,
): Promise<User> {
  const supabase = getSupabase();
  const cleanEmail = email.trim().toLowerCase();

  if (!consumePasswordAttempt(cleanEmail)) {
    throw new Error('Muitas tentativas. Aguarde um minuto antes de tentar novamente.');
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: cleanEmail,
    password,
    ...(captchaToken ? { options: { captchaToken } } : {}),
  });

  if (error) throw error;
  passwordAttempts.delete(cleanEmail);

  // Marca antes de buscar o perfil: o AuthProvider também carrega o perfil em
  // paralelo e precisa saber que esta sessão veio de um login explícito.
  markFreshLogin();

  const profile = await fetchProfile(data.user.id);

  if (!profile) {
    clearFreshLogin();
    await supabase.auth.signOut();
    throw new Error('Perfil não encontrado. Verifique se o banco foi configurado.');
  }

  if (!isAdminRole(profile.role)) {
    clearFreshLogin();
    await supabase.auth.signOut();
    throw new Error('Esta conta não tem acesso ao Painel Administrativo.');
  }

  return profile;
}

/**
 * Primeiro acesso administrativo no app nativo via Google.
 * O CAPTCHA do Supabase não é aplicado ao OAuth (só a senha/OTP/passkey),
 * então o Google cria a sessão no aparelho e permite ativar a biometria.
 */
export async function signInAdminWithGoogle(): Promise<User | 'canceled'> {
  const supabase = getSupabase();

  if (Platform.OS === 'web') {
    throw new Error('Na web, use e-mail e senha ou chave de acesso.');
  }

  const result = await signInWithGoogle();
  if (result !== 'success') return 'canceled';

  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  if (!data.session) {
    throw new Error('Não foi possível concluir o login com Google.');
  }

  const profile = await fetchProfile(data.session.user.id);

  if (!profile) {
    clearFreshLogin();
    await supabase.auth.signOut({ scope: 'local' });
    throw new Error('Perfil não encontrado. Verifique se o banco foi configurado.');
  }

  if (!isAdminRole(profile.role)) {
    clearFreshLogin();
    await supabase.auth.signOut({ scope: 'local' });
    throw new Error('Esta conta não tem acesso ao Painel Administrativo.');
  }

  return profile;
}

/**
 * Login da administradora com passkey (WebAuthn), disponível apenas na web.
 * A chave de acesso identifica a conta sem e-mail/senha; o papel é validado
 * depois e a sessão é encerrada se não for da administração.
 */
export async function signInAdminWithPasskey(
  captchaToken?: string,
): Promise<User> {
  const supabase = getSupabase();

  if (Platform.OS !== 'web') {
    throw new Error('Chaves de acesso estão disponíveis apenas no navegador.');
  }

  const { data, error } = await supabase.auth.signInWithPasskey(
    captchaToken ? { options: { captchaToken } } : undefined,
  );
  if (error) throw error;
  if (!data.session) {
    throw new Error('Não foi possível entrar com a chave de acesso.');
  }

  markFreshLogin();

  const profile = await fetchProfile(data.session.user.id);

  if (!profile) {
    clearFreshLogin();
    await supabase.auth.signOut({ scope: 'local' });
    throw new Error('Perfil não encontrado. Verifique se o banco foi configurado.');
  }

  if (!isAdminRole(profile.role)) {
    clearFreshLogin();
    await supabase.auth.signOut({ scope: 'local' });
    throw new Error('Esta conta não tem acesso ao Painel Administrativo.');
  }

  return profile;
}
