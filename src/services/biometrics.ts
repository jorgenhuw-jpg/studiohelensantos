import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const BIOMETRIC_PREFERENCE_KEY = 'studiohelen.admin.biometric-unlock';

/**
 * Desbloqueio biométrico LOCAL do painel (Face ID / impressão digital).
 *
 * Importante: isto protege o acesso ao app neste aparelho, reaproveitando a
 * sessão já persistida. Não é uma credencial WebAuthn verificada pelo servidor.
 * No navegador o acesso é sempre por e-mail/senha (fallback seguro).
 */
export async function isBiometricSupported(): Promise<boolean> {
  if (Platform.OS === 'web') return false;

  const [hasHardware, isEnrolled] = await Promise.all([
    LocalAuthentication.hasHardwareAsync(),
    LocalAuthentication.isEnrolledAsync(),
  ]);

  return hasHardware && isEnrolled;
}

export async function getBiometricLabel(): Promise<string> {
  if (Platform.OS === 'web') return 'Biometria';

  const types = await LocalAuthentication.supportedAuthenticationTypesAsync();

  if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) {
    return 'Face ID';
  }
  if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) {
    return 'Impressão digital';
  }
  return 'Biometria';
}

export async function authenticateWithBiometrics(): Promise<boolean> {
  if (Platform.OS === 'web') return false;

  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: 'Desbloqueie o painel do Studio Helen Santos',
    cancelLabel: 'Usar senha',
    disableDeviceFallback: true,
  });

  return result.success;
}

export async function isBiometricEnabled(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  return (await SecureStore.getItemAsync(BIOMETRIC_PREFERENCE_KEY)) === '1';
}

export async function setBiometricEnabled(enabled: boolean): Promise<void> {
  if (Platform.OS === 'web') return;

  if (enabled) {
    await SecureStore.setItemAsync(BIOMETRIC_PREFERENCE_KEY, '1');
  } else {
    await SecureStore.deleteItemAsync(BIOMETRIC_PREFERENCE_KEY);
  }
}
