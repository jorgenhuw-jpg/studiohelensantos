import { getSupabase } from '@/lib/supabase';
import { getErrorMessage } from '@/utils/errors';

/**
 * Diagnóstico temporário das fotos da vitrine.
 * O flag fica no banco e é controlado somente pelo Admin Manager.
 */

export interface PhotoUrlCheck {
  ok: boolean;
  status: number | null;
  statusText: string | null;
  contentType: string | null;
  contentLength: number | null;
  elapsedMs: number;
  detail: string | null;
}

export async function getPhotoDiagnosticsEnabled(): Promise<boolean> {
  const { data, error } = await getSupabase()
    .from('salon_settings')
    .select('photo_diagnostics_enabled')
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return Boolean(
    (data as { photo_diagnostics_enabled?: boolean } | null)?.photo_diagnostics_enabled,
  );
}

/** A RPC confirma no banco que a sessão é do Admin Manager. */
export async function setPhotoDiagnosticsEnabled(enabled: boolean): Promise<void> {
  const { error } = await getSupabase().rpc('set_photo_diagnostics_enabled', {
    p_enabled: enabled,
  });

  if (error) throw error;
}

/** Mostra só o caminho do arquivo — nunca o token da URL assinada. */
export function redactPhotoUrl(value: string): string {
  const clean = value.split('?')[0].split('#')[0];
  try {
    const parts = new URL(clean).pathname.split('/').filter(Boolean);
    return parts.slice(-2).join('/');
  } catch {
    return clean.slice(-120);
  }
}

function sanitizeDetail(value: string): string {
  return value.replace(/https?:\/\/\S+/gi, '[URL oculta]').slice(0, 240);
}

/**
 * Faz uma requisição parcial e aborta logo após os cabeçalhos: suficiente para
 * saber se o arquivo é servido sem baixar os ~9 MB da foto.
 */
export async function inspectPhotoUrl(url: string): Promise<PhotoUrlCheck> {
  const startedAt = Date.now();
  const controller = new AbortController();

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Range: 'bytes=0-1023' },
      cache: 'no-store',
      signal: controller.signal,
    });

    const headerLength = Number(response.headers.get('content-length') ?? 0);
    const result: PhotoUrlCheck = {
      ok: response.ok || response.status === 206,
      status: response.status,
      statusText: response.statusText?.trim() || null,
      contentType: response.headers.get('content-type'),
      contentLength: Number.isFinite(headerLength) && headerLength > 0 ? headerLength : null,
      elapsedMs: Date.now() - startedAt,
      detail: null,
    };

    controller.abort();
    return result;
  } catch (reason) {
    return {
      ok: false,
      status: null,
      statusText: null,
      contentType: null,
      contentLength: null,
      elapsedMs: Date.now() - startedAt,
      detail: sanitizeDetail(getErrorMessage(reason)),
    };
  }
}

/** Tradução curta do status para o painel da vitrine. */
export function describePhotoCheck(check: PhotoUrlCheck): string | null {
  if (check.status === null) return 'A requisição não chegou ao servidor.';
  if (check.status === 403 || check.status === 401) {
    return 'Acesso negado — verifique a política de leitura do bucket.';
  }
  if (check.status === 404) return 'Arquivo não encontrado no caminho salvo.';
  if (check.status === 429) return 'Muitas requisições — aguarde e tente novamente.';
  if (check.ok) return 'Arquivo servido com sucesso.';
  return 'O servidor recusou o download da foto.';
}
