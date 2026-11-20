import { useEffect } from 'react';
import { Platform } from 'react-native';

import { registerServiceWorker } from '@/services/push';

/**
 * Versão do favicon. Altere o sufixo ao trocar o arquivo para forçar os
 * navegadores a baixarem novamente o ícone (o cache de favicon é persistente).
 */
const FAVICON_URL = '/favicon.ico?v=2';

/**
 * Registra o service worker e injeta os metadados do PWA em ambientes web.
 */
export function PushBootstrap() {
  useEffect(() => {
    if (Platform.OS !== 'web') return;

    const favicon = document.querySelector('link[rel="icon"]') as HTMLLinkElement | null;
    if (favicon) {
      if (!favicon.href.includes(FAVICON_URL)) favicon.href = FAVICON_URL;
    } else {
      const link = document.createElement('link');
      link.rel = 'icon';
      link.href = FAVICON_URL;
      document.head.appendChild(link);
    }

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
