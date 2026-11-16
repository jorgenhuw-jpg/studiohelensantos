import * as Linking from 'expo-linking';
import { Redirect, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { BrandMark } from '@/components/brand/BrandMark';
import { Button } from '@/components/ui/Button';
import { ErrorBanner } from '@/components/ui/ErrorBanner';
import { LoadingScreen } from '@/components/ui/LoadingScreen';
import { Screen } from '@/components/ui/Screen';
import { colors, spacing } from '@/constants/theme';
import { getSupabase } from '@/lib/supabase';
import {
  completeSessionFromUrl,
  getCallbackErrorFromUrl,
} from '@/services/auth';
import { useAuth } from '@/store/auth-context';
import { getErrorMessage } from '@/utils/errors';
import { resolveAppRoute } from '@/utils/profile';
import { StyleSheet, Text, View } from 'react-native';

/**
 * Retorno do OAuth (Google/Apple).
 * No web o Supabase pode concluir a sessão automaticamente; no nativo o
 * helper já troca o código antes de chegar aqui. Esta tela cobre os dois casos.
 */
export default function AuthCallbackScreen() {
  const { session, profile, isBootstrapping, profileError } = useAuth();
  const router = useRouter();

  const [processing, setProcessing] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current) return;
    handled.current = true;

    let active = true;

    (async () => {
      try {
        const url =
          Platform.OS === 'web' && typeof window !== 'undefined'
            ? window.location.href
            : (await Linking.getInitialURL()) ?? '';

        const providerError = url ? getCallbackErrorFromUrl(url) : null;

        if (providerError) {
          if (active) setError(providerError);
          return;
        }

        const supabase = getSupabase();
        const { data } = await supabase.auth.getSession();

        // `detectSessionInUrl` (web) ou o fluxo nativo já concluíram a sessão.
        if (data.session) return;

        if (!url) {
          if (active) {
            setError('Não foi possível concluir o login. Tente novamente.');
          }
          return;
        }

        await completeSessionFromUrl(url);
      } catch (callbackError) {
        let hasSession = false;

        try {
          const { data } = await getSupabase().auth.getSession();
          hasSession = Boolean(data.session);
        } catch {
          hasSession = false;
        }

        if (active && !hasSession) {
          setError(
            getErrorMessage(
              callbackError,
              'Não foi possível concluir o login. Tente novamente.',
            ),
          );
        }
      } finally {
        if (active) setProcessing(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  if (isBootstrapping || processing) {
    return <LoadingScreen brand message="Concluindo seu login..." />;
  }

  if (error || profileError) {
    return (
      <Screen scroll centered>
        <BrandMark compact />
        <View style={styles.bannerWrapper}>
          <ErrorBanner
            message={error ?? profileError ?? 'Não foi possível concluir o login.'}
          />
        </View>
        <Button title="Voltar ao login" onPress={() => router.replace('/login')} />
      </Screen>
    );
  }

  if (session && profile) {
    return <Redirect href={resolveAppRoute(profile)} />;
  }

  if (session) {
    return <LoadingScreen message="Carregando seu perfil..." />;
  }

  return (
    <Screen scroll centered>
      <BrandMark compact />
      <View style={styles.bannerWrapper}>
        <ErrorBanner message="Não foi possível concluir o login. Tente novamente." />
      </View>
      <Button title="Voltar ao login" onPress={() => router.replace('/login')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  bannerWrapper: {
    marginTop: spacing.xxl,
    marginBottom: spacing.xl,
  },
});
