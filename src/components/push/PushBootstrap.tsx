import { useEffect } from 'react';
import { Platform } from 'react-native';

import { registerServiceWorker } from '@/services/push';

/**
 * Registra o service worker e injeta o manifest do PWA em ambientes web.
 */
export function PushBootstrap() {
  useEffect(() => {
    if (Platform.OS !== 'web') return;

    if (!document.querySelector('link[rel="manifest"]')) {
      const link = document.createElement('link');
      link.rel = 'manifest';
      link.href = '/manifest.json';
      document.head.appendChild(link);
    }

    if (!document.querySelector('link[rel="apple-touch-icon"]')) {
      const apple = document.createElement('link');
      apple.rel = 'apple-touch-icon';
      apple.href = '/icons/apple-touch-icon.png';
      document.head.appendChild(apple);
    }

    void registerServiceWorker();
  }, []);

  return null;
}
