import { getSupabase } from '@/lib/supabase';
import type { Service, ServiceInsert, ServiceUpdate } from '@/types/database';
import { base64ToBytes, extensionFromMime } from '@/utils/base64';

import {
  SERVICE_IMAGE_BUCKET,
  serviceImagePath,
  signServiceImages,
} from './service-images';

const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Grava sempre caminhos, nunca URLs assinadas (que expiram). */
function normalizeImages<T extends { before_after_images?: string[] | null }>(input: T): T {
  if (!input.before_after_images) return input;

  return {
    ...input,
    before_after_images: input.before_after_images
      .map((value) => serviceImagePath(value))
      .filter((value): value is string => Boolean(value)),
  };
}

export async function listAllServices(): Promise<Service[]> {
  const { data, error } = await getSupabase()
    .from('services')
    .select('*')
    .order('category')
    .order('name');

  if (error) throw error;
  return signServiceImages((data ?? []) as Service[]);
}

export async function createService(input: ServiceInsert): Promise<Service> {
  const { data, error } = await getSupabase()
    .from('services')
    .insert(normalizeImages(input))
    .select('*')
    .single();

  if (error) throw error;
  return (await signServiceImages([data as Service]))[0];
}

export async function updateService(id: string, patch: ServiceUpdate): Promise<Service> {
  const { data, error } = await getSupabase()
    .from('services')
    .update(normalizeImages(patch))
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;
  return (await signServiceImages([data as Service]))[0];
}

export async function setServiceActive(id: string, isActive: boolean): Promise<Service> {
  return updateService(id, { is_active: isActive });
}

export async function countServiceUsage(id: string): Promise<number> {
  const { count, error } = await getSupabase()
    .from('appointments')
    .select('id', { count: 'exact', head: true })
    .contains('service_ids', [id]);

  if (error) throw error;
  return count ?? 0;
}

export async function deleteService(id: string): Promise<void> {
  const usage = await countServiceUsage(id);

  if (usage > 0) {
    throw new Error(
      'Este serviço já foi usado em agendamentos. Desative-o em vez de excluir.',
    );
  }

  const { error } = await getSupabase().from('services').delete().eq('id', id);

  if (error) throw error;
}

export async function uploadServiceImage(
  serviceId: string,
  image: { base64: string; mimeType?: string | null },
): Promise<string> {
  const supabase = getSupabase();
  const mimeType = (image.mimeType ?? 'image/jpeg').toLowerCase();

  if (!ALLOWED_IMAGE_MIME.has(mimeType)) {
    throw new Error('Use uma imagem JPEG, PNG ou WebP.');
  }

  const bytes = base64ToBytes(image.base64);
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_IMAGE_BYTES) {
    throw new Error('A imagem deve ter até 5 MB.');
  }

  const extension = extensionFromMime(mimeType);
  const path = `${serviceId}/${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 9)}.${extension}`;

  const { error } = await supabase.storage
    .from(SERVICE_IMAGE_BUCKET)
    .upload(path, bytes, {
      contentType: mimeType,
      upsert: false,
    });

  if (error) throw error;

  // O bucket é privado: guardamos o caminho e assinamos na leitura.
  return path;
}

export async function removeServiceImage(urlOrPath: string): Promise<void> {
  const path = serviceImagePath(urlOrPath);
  if (!path) return;

  const { error } = await getSupabase()
    .storage.from(SERVICE_IMAGE_BUCKET)
    .remove([path]);

  if (error) throw error;
}
