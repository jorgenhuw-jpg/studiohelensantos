import { getSupabase } from '@/lib/supabase';

export const SERVICE_IMAGE_BUCKET = 'service-images';
export const SERVICE_IMAGE_TTL_SECONDS = 60 * 60;

const MARKER = `/${SERVICE_IMAGE_BUCKET}/`;

/**
 * Aceita caminho relativo, URL pública antiga ou URL assinada e devolve apenas
 * o caminho no bucket (o valor que deve ser gravado no banco).
 */
export function serviceImagePath(value: string | null | undefined): string | null {
  if (!value) return null;

  const index = value.indexOf(MARKER);
  const raw = (index === -1 ? value : value.slice(index + MARKER.length))
    .split('?')[0]
    .split('#')[0];

  if (!raw) return null;

  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/**
 * Troca os caminhos salvos no banco por URLs assinadas de curta duração.
 * Se a assinatura falhar, mantém o valor original para não quebrar a tela.
 */
export async function signServiceImages<
  T extends { before_after_images: string[] | null },
>(rows: T[]): Promise<T[]> {
  const paths = Array.from(
    new Set(
      rows
        .flatMap((row) => row.before_after_images ?? [])
        .map((value) => serviceImagePath(value))
        .filter((value): value is string => Boolean(value)),
    ),
  );

  if (paths.length === 0) return rows;

  const { data, error } = await getSupabase()
    .storage.from(SERVICE_IMAGE_BUCKET)
    .createSignedUrls(paths, SERVICE_IMAGE_TTL_SECONDS);

  if (error || !data) return rows;

  const byPath = new Map<string, string>();
  for (const item of data as Array<{ path: string | null; signedUrl: string | null }>) {
    if (item.path && item.signedUrl) byPath.set(item.path, item.signedUrl);
  }

  return rows.map((row) => ({
    ...row,
    before_after_images: (row.before_after_images ?? []).map((value) => {
      const path = serviceImagePath(value);
      return (path ? byPath.get(path) : null) ?? value;
    }),
  }));
}
