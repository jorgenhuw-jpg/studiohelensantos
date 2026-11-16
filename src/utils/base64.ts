/**
 * Conversão de base64 para bytes (upload no Supabase Storage).
 *
 * `expo-image-picker` devolve a imagem em base64 nos dois lados (web e nativo).
 * Evitamos depender de `Buffer`, `atob` ou `expo-file-system` para funcionar
 * igual em todos os alvos.
 */

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function base64ToBytes(input: string): Uint8Array {
  const base64 = input.includes(',') ? input.slice(input.indexOf(',') + 1) : input;
  const clean = base64.replace(/[^A-Za-z0-9+/=]/g, '');

  const padding = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  const byteLength = Math.floor((clean.length * 3) / 4) - padding;

  const bytes = new Uint8Array(Math.max(0, byteLength));
  let index = 0;

  for (let i = 0; i < clean.length; i += 4) {
    const c1 = ALPHABET.indexOf(clean[i] ?? '=');
    const c2 = ALPHABET.indexOf(clean[i + 1] ?? '=');
    const c3 = clean[i + 2] === '=' || clean[i + 2] === undefined ? 0 : ALPHABET.indexOf(clean[i + 2]);
    const c4 = clean[i + 3] === '=' || clean[i + 3] === undefined ? 0 : ALPHABET.indexOf(clean[i + 3]);

    if (c1 < 0 || c2 < 0 || c3 < 0 || c4 < 0) continue;

    const triple = (c1 << 18) | (c2 << 12) | (c3 << 6) | c4;

    if (index < bytes.length) bytes[index++] = (triple >> 16) & 0xff;
    if (index < bytes.length) bytes[index++] = (triple >> 8) & 0xff;
    if (index < bytes.length) bytes[index++] = triple & 0xff;
  }

  return bytes;
}

/** Bytes → base64 (usado só para conferir/gerar data URI em testes). */
export function bytesToBase64(bytes: Uint8Array): string {
  let result = '';

  for (let i = 0; i < bytes.length; i += 3) {
    const b1 = bytes[i] ?? 0;
    const b2 = bytes[i + 1];
    const b3 = bytes[i + 2];

    const triple = (b1 << 16) | ((b2 ?? 0) << 8) | (b3 ?? 0);

    result += ALPHABET[(triple >> 18) & 63];
    result += ALPHABET[(triple >> 12) & 63];
    result += b2 === undefined ? '=' : ALPHABET[(triple >> 6) & 63];
    result += b3 === undefined ? '=' : ALPHABET[triple & 63];
  }

  return result;
}

/** Extensão do arquivo a partir do mime type devolvido pelo seletor. */
export function extensionFromMime(mimeType: string | null | undefined): string {
  const map: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'image/heic': 'heic',
    'image/heif': 'heif',
  };

  return map[(mimeType ?? '').toLowerCase()] ?? 'jpg';
}
