import { getSalonSettings } from '@/services/scheduling';
import { getSupabase } from '@/lib/supabase';
import type { SalonSettings, SalonSettingsUpdate } from '@/types/database';

export async function saveSalonSettings(
  patch: SalonSettingsUpdate,
): Promise<SalonSettings> {
  const current = await getSalonSettings();

  const { data, error } = await getSupabase()
    .from('salon_settings')
    .update(patch)
    .eq('id', current.id)
    .select('*')
    .single();

  if (error) throw error;
  return data;
}
