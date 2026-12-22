import { supabase } from '../lib/supabase';
import type { ApiResponse } from '../types/models';

export async function refreshCampusEvents(): Promise<ApiResponse<{ count?: number }>> {
  try {
    const { data, error } = await supabase.functions.invoke<ApiResponse<{ count?: number }>>(
      'fetch-campus-events',
    );
    if (error) throw error;
    if (!data) {
      return { ok: false, error_code: 'empty', message: 'Kampüs etkinlik servisinden yanıt alınamadı.' };
    }
    return data;
  } catch {
    return {
      ok: false,
      error_code: 'fetch',
      message: 'Kampüs etkinlikleri alınamadı; kayıtlı etkinlikler gösteriliyor.',
    };
  }
}
