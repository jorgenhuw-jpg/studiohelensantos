import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import type { Database } from '@/types/database';

import { env } from './env';

let client: SupabaseClient<Database> | null = null;

/**
 * Cliente Supabase único (lazy).
 *
 * Só é criado quando efetivamente usado, assim a Etapa 1 roda sem `.env`.
 * Sessão persistida em AsyncStorage (web e mobile); no mobile o refresh token
 * é renovado apenas com o app em primeiro plano.
 */
export function getSupabase(): SupabaseClient<Database> {
  if (!client) {
    client = createClient<Database>(env.supabaseUrl, env.supabaseAnonKey, {
      auth: {
        storage: AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: Platform.OS === 'web',
      },
    });

    if (Platform.OS !== 'web') {
      AppState.addEventListener('change', (state) => {
        if (!client) return;
        if (state === 'active') {
          void client.auth.startAutoRefresh();
        } else {
          void client.auth.stopAutoRefresh();
        }
      });
    }
  }

  return client;
}

export type { Database };
