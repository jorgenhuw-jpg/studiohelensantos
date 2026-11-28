/**
 * Widget do Cloudflare Turnstile, exclusivo da web.
 *
 * O token gerado aqui é enviado ao Supabase Auth junto com e-mail/senha quando
 * a proteção CAPTCHA estiver ativada no projeto. No nativo o widget não existe;
 * a tela de login trata isso separadamente.
 */

import { createElement, useEffect, useRef } from 'react';
import { Platform } from 'react-native';

const TURNSTILE_SCRIPT_SRC =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

interface TurnstileInstance {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      callback: (token: string) => void;
      'error-callback'?: () => void;
      'expired-callback'?: () => void;
      theme?: 'light' | 'dark' | 'auto';
      size?: 'normal' | 'compact' | 'flexible';
    },
  ) => string;
  reset: (widgetId?: string) => void;
  remove: (widgetId?: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileInstance;
  }
}

interface TurnstileWidgetProps {
  siteKey: string;
  onTokenChange: (token: string | null) => void;
  /** Incrementar após cada tentativa para descartar o token usado. */
  resetSignal: number;
}

export function TurnstileWidget({
  siteKey,
  onTokenChange,
  resetSignal,
}: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onTokenRef = useRef(onTokenChange);
  onTokenRef.current = onTokenChange;

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined' || !siteKey) return;

    let cancelled = false;

    const mount = () => {
      if (cancelled || !window.turnstile || !containerRef.current) return;

      try {
        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey: siteKey,
          callback: (token) => onTokenRef.current(token),
          'error-callback': () => onTokenRef.current(null),
          'expired-callback': () => onTokenRef.current(null),
          theme: 'auto',
          size: 'flexible',
        });
      } catch {
        onTokenRef.current(null);
      }
    };

    if (window.turnstile) {
      mount();
    } else {
      let script = document.querySelector<HTMLScriptElement>(
        'script[data-turnstile="true"]',
      );

      if (!script) {
        script = document.createElement('script');
        script.src = TURNSTILE_SCRIPT_SRC;
        script.async = true;
        script.defer = true;
        script.dataset.turnstile = 'true';
        document.head.appendChild(script);
      }

      script.addEventListener('load', mount, { once: true });
      script.addEventListener('error', () => onTokenRef.current(null), {
        once: true,
      });
    }

    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // O widget pode já ter sido removido pelo próprio Cloudflare.
        }
        widgetIdRef.current = null;
      }
    };
  }, [siteKey]);

  useEffect(() => {
    if (resetSignal === 0 || !widgetIdRef.current || !window.turnstile) return;

    try {
      window.turnstile.reset(widgetIdRef.current);
    } catch {
      // Token expirado: o próprio widget já gera outro.
    }
    onTokenRef.current(null);
  }, [resetSignal]);

  if (Platform.OS !== 'web' || !siteKey) return null;

  return createElement('div', { ref: containerRef });
}
