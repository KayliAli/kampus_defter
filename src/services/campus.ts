import { supabase } from '../lib/supabase';
import type { ApiResponse } from '../types/models';

export const CAMPUS_SOURCES = [
  { id: 'malatya-inonu-muhendislik', label: 'Malatya, İnönü Üniversitesi' },
] as const;

export const CAMPUS_SOURCE_ID = CAMPUS_SOURCES[0].id;
export const CAMPUS_SOURCE_LABEL = CAMPUS_SOURCES[0].label;

export async function refreshCampusEvents(
  sourceId: string,
): Promise<ApiResponse<{ count?: number }>> {
  try {
    const { data, error } = await supabase.functions.invoke<ApiResponse<{ count?: number }>>(
      'fetch-campus-events',
      { body: { source_id: sourceId } },
    );
    if (error) throw error;
    if (!data) {
      return { ok: false, error_code: 'empty', message: 'Kampüs etkinlik servisinden yanıt alınamadı.' };
    }
    return data;
  } catch (error) {
    return {
      ok: false,
      error_code: 'fetch',
      message: error instanceof Error
        ? `Kampüs etkinlikleri alınamadı: ${error.message}`
        : 'Kampüs etkinlikleri alınamadı; kayıtlı etkinlikler gösteriliyor.',
    };
  }
}
