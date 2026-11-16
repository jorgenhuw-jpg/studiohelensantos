import { useEffect } from 'react';
import { Platform } from 'react-native';

import { registerServiceWorker } from '@/services/push';

/**
 * Registra o service worker em ambientes web. Roda uma vez na montagem.
 * A inscrição push em si é feita sob demanda (toggle de notificações).
 */
export function PushBootstrap() {
  useEffect(() => {
    if (Platform.OS !== 'web') return;

    void registerServiceWorker();
  }, []);

  return null;
}
