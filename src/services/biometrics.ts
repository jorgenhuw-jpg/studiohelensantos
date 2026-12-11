import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const PREFERENCE_PREFIX = 'studiohelen.biometric-unlock.';

/**
 * Desbloqueio biométrico LOCAL do painel administrativo (Android/iOS).
 *
 * Importante: a biometria protege o acesso ao app neste aparelho, reaproveitando
 * a sessão já persistida pelo Supabase. Ela não substitui a autenticação no
 * servidor e não é uma credencial WebAuthn. Para o PWA, use passkeys
 * (`src/services/passkeys.ts`).
 */

function isNative(): boolean {
  return Platform.OS !== 'web';
}

function preferenceKey(userId: string): string {
  return `${PREFERENCE_PREFIX}${userId}`;
}

/** Aparelho com sensor biométrico e ao menos uma digital/rosto cadastrado. */
export async function isBiometricSupported(): Promise<boolean> {
  if (!isNative()) return false;

  try {
    const [hasHardware, isEnrolled] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
    ]);

    return hasHardware && isEnrolled;
  } catch {
    return false;
  }
}

/** Nome amigável do que o aparelho oferece (Face ID, digital etc.). */
export async function getBiometricLabel(): Promise<string> {
  if (!isNative()) return 'Biometria';

  try {
    const types = await LocalAuthentication.supportedAuthenticationTypesAsync();

    if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) {
      return Platform.OS === 'ios' ? 'Face ID' : 'Reconhecimento facial';
    }
    if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) {
      return 'Impressão digital';
    }
  } catch {
    // Cai no rótulo genérico.
  }

  return 'Biometria';
}

/** Exibe o prompt nativo e retorna `true` somente se a validação passou. */
export async function authenticateWithBiometrics(
  promptMessage = 'Desbloqueie o painel do Studio Helen Santos',
): Promise<boolean> {
  if (!isNative()) return false;

  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      cancelLabel: 'Usar senha',
      disableDeviceFallback: true,
    });

    return result.success;
  } catch {
    return false;
  }
}

export async function isBiometricEnabled(userId: string): Promise<boolean> {
  if (!isNative() || !userId) return false;

  try {
    return (await SecureStore.getItemAsync(preferenceKey(userId))) === '1';
  } catch {
    return false;
  }
}

export async function setBiometricEnabled(
  userId: string,
  enabled: boolean,
): Promise<void> {
  if (!isNative() || !userId) return;

  if (enabled) {
    await SecureStore.setItemAsync(preferenceKey(userId), '1');
  } else {
    await SecureStore.deleteItemAsync(preferenceKey(userId));
  }
}
