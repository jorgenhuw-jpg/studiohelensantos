/**
 * Variáveis públicas do app (embutidas no bundle pelo Expo).
 * Configure em `.env` na raiz — veja `.env.example`.
 *
 * Importante: apenas valores `EXPO_PUBLIC_*` chegam ao cliente.
 * A `anon key` do Supabase é pública por design; a segurança real vem das
 * políticas de RLS em `database/02_rls.sql`.
 */

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

function required(value: string | undefined, name: string): string {
  if (!value || value.trim().length === 0) {
    throw new Error(
      `[env] ${name} não configurada. Copie .env.example para .env e preencha com os dados do projeto Supabase.`,
    );
  }
  return value.trim();
}

export const env = {
  get supabaseUrl(): string {
    return required(supabaseUrl, 'EXPO_PUBLIC_SUPABASE_URL');
  },
  get supabaseAnonKey(): string {
    return required(supabaseAnonKey, 'EXPO_PUBLIC_SUPABASE_ANON_KEY');
  },
};

export const isSupabaseConfigured = Boolean(
  supabaseUrl?.trim() && supabaseAnonKey?.trim(),
);
