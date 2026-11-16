import { getSupabase } from '@/lib/supabase';
import type { Service, ServiceInsert, ServiceUpdate } from '@/types/database';
import { base64ToBytes, extensionFromMime } from '@/utils/base64';

export async function listAllServices(): Promise<Service[]> {
  const { data, error } = await getSupabase()
    .from('services')
    .select('*')
    .order('category')
    .order('name');

  if (error) throw error;
  return data ?? [];
}

export async function createService(input: ServiceInsert): Promise<Service> {
  const { data, error } = await getSupabase()
    .from('services')
    .insert(input)
    .select('*')
    .single();

  if (error) throw error;
  return data;
}

export async function updateService(id: string, patch: ServiceUpdate): Promise<Service> {
  const { data, error } = await getSupabase()
    .from('services')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;
  return data;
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
  const extension = extensionFromMime(image.mimeType);
  const path = `${serviceId}/${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 9)}.${extension}`;

  const bytes = base64ToBytes(image.base64);

  const { error } = await supabase.storage
    .from('service-images')
    .upload(path, bytes, {
      contentType: image.mimeType ?? 'image/jpeg',
      upsert: false,
    });

  if (error) throw error;

  const { data } = supabase.storage.from('service-images').getPublicUrl(path);

  return data.publicUrl;
}

export async function removeServiceImage(url: string): Promise<void> {
  const marker = '/service-images/';
  const index = url.indexOf(marker);

  if (index === -1) return;

  const path = decodeURIComponent(url.slice(index + marker.length).split('?')[0]);

  const { error } = await getSupabase().storage.from('service-images').remove([path]);

  if (error) throw error;
}
