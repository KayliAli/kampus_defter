import { createClient } from 'npm:@supabase/supabase-js@2';
import { encodeBase64 } from 'jsr:@std/encoding@1/base64';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RETRYABLE_AI_STATUSES = new Set([408, 429, 500, 502, 503, 504]);
const FALLBACK_AI_STATUSES = new Set([500, 502, 503, 504]);
const FALLBACK_AI_MODEL = 'gemini-3.6-flash';
const MAX_AI_ATTEMPTS = 2;
const AI_REQUEST_TIMEOUT_MS = 60000;

const okJson = (data: unknown, message = '') =>
  Response.json({ ok: true, data, message }, { headers: CORS });

const failJson = (error_code: string, message: string) =>
  Response.json({ ok: false, error_code, message }, { headers: CORS });

function isTimeoutError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'name' in error && error.name === 'TimeoutError';
}

function parseModelJson(raw: string): Record<string, unknown> {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const parsed = JSON.parse(cleaned);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Geçersiz JSON nesnesi');
  }
  return parsed as Record<string, unknown>;
}

async function requestGemini(
  model: string,
  apiKey: string,
  body: unknown,
  maxAttempts = MAX_AI_ATTEMPTS,
): Promise<Response> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(AI_REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      if (isTimeoutError(error)) throw error;
      if (attempt === maxAttempts - 1) throw error;
      await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt + Math.random() * 250));
      continue;
    }

    if (!RETRYABLE_AI_STATUSES.has(response.status) || attempt === maxAttempts - 1) {
      return response;
    }

    await response.arrayBuffer();
    await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt + Math.random() * 250));
  }

  throw new Error('Gemini isteği tamamlanamadı.');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  let stage = 'İstek hazırlanıyor';
  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const apiKey =
      req.headers.get('apikey') ||
      Deno.env.get('SUPABASE_ANON_KEY') ||
      Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ||
      '';
    const auth = req.headers.get('Authorization') ?? '';
    const token = auth.replace(/^Bearer\s+/i, '').trim();
    if (!supabaseUrl || !apiKey || !token) return failJson('auth', 'Oturum geçersiz.');

    const db = createClient(supabaseUrl, apiKey, {
      global: { headers: { Authorization: auth } },
    });
    const { data: { user }, error: authError } = await db.auth.getUser(token);
    if (authError || !user) return failJson('auth', 'Oturum geçersiz.');

    const geminiKey = Deno.env.get('GEMINI_API_KEY')?.trim();
    const geminiModel = Deno.env.get('GEMINI_MODEL')?.trim() || 'gemini-3.8-flash';
    if (!geminiKey) return failJson('config', 'Yapay zekâ API anahtarı tanımlı değil.');

    const body = await req.json();
    const note_id = String(body?.note_id ?? '').trim();
    const rawCourseId = body?.course_id ? String(body.course_id).trim() : null;
    const course_id = rawCourseId && UUID_RE.test(rawCourseId) ? rawCourseId : null;
    const title = String(body?.title ?? '').trim().slice(0, 200) || 'Ders notu';
    const photo_paths = body?.photo_paths;

    if (
      !UUID_RE.test(note_id) ||
      !Array.isArray(photo_paths) ||
      !photo_paths.length ||
      photo_paths.length > 8 ||
      !photo_paths.every((p) => {
        const path = String(p);
        return path.startsWith(`${user.id}/${note_id}/`) && !path.includes('..');
      })
    ) {
      return failJson('input', 'Fotoğraf listesi veya not kimliği geçersiz.');
    }

    const images = [];
    stage = 'Tahta fotoğrafları okunuyor';
    for (const p of photo_paths) {
      const { data, error } = await db.storage.from('note-photos').download(String(p));
      if (error) throw error;
      images.push({
        inline_data: { mime_type: 'image/jpeg', data: encodeBase64(await data.arrayBuffer()) },
      });
    }

    const prompt =
      'Sen üniversite ders tahtası fotoğraflarını düzenli çalışma notuna dönüştüren bir asistansın. ' +
      'Eğik açıları, el yazısını ve matematiksel formülleri dikkatlice okuyarak Türkçe çıktı üret. ' +
      'Yalnızca şu şemada geçerli JSON döndür: ' +
      '{"clean_markdown": string (yalnızca okunaklı düz metin/Markdown yedeği), ' +
      '"clean_html": string (tahtadaki ders notunun profesyonel HTML sürümü; güvenli sınırlı HTML kullan: h1-h4, p, strong, em, ul, ol, li, blockquote, pre, code, table, thead, tbody, tr, th, td, br, hr, sub, sup, div ve span; görsel sınıfları veya style kullanma; tabloları ve bölümleri düzenli kur; formülleri LaTeX olarak $...$ veya $$...$$ içine al ve OCR hatalarını düzelt), ' +
      '"key_concepts": string[] (anahtar kavramlar), ' +
      '"exam_highlights": string[] (sınavda çıkabilir odak noktaları), ' +
      '"suggested_actions": string[] (kısa, uygulanabilir çalışma görevleri veya hatırlatma önerileri)}';

    stage = 'Yapay zekâ notları oluşturuyor';
    const requestBody = {
      contents: [{ parts: [{ text: prompt }, ...images] }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          properties: {
            clean_markdown: { type: 'STRING' },
            clean_html: { type: 'STRING' },
            key_concepts: { type: 'ARRAY', items: { type: 'STRING' } },
            exam_highlights: { type: 'ARRAY', items: { type: 'STRING' } },
            suggested_actions: { type: 'ARRAY', items: { type: 'STRING' } },
          },
          required: ['clean_markdown', 'clean_html', 'key_concepts', 'exam_highlights', 'suggested_actions'],
        },
      },
    };
    let usedModel = geminiModel;
    let res: Response;
    try {
      res = await requestGemini(usedModel, geminiKey, requestBody);
    } catch (error) {
      if (!isTimeoutError(error)) throw error;
      if (usedModel === FALLBACK_AI_MODEL) {
        return failJson('ai_unavailable', 'Gemini yanıtı 60 saniye içinde gelmedi. Lütfen biraz sonra tekrar deneyin.');
      }

      console.warn(`Gemini model "${usedModel}" zaman aşımına uğradı; yedek model deneniyor.`);
      usedModel = FALLBACK_AI_MODEL;
      try {
        res = await requestGemini(usedModel, geminiKey, requestBody, 1);
      } catch (fallbackError) {
        if (!isTimeoutError(fallbackError)) throw fallbackError;
        return failJson(
          'ai_unavailable',
          'Gemini ana modeli ve yedek modeli 60 saniye içinde yanıt vermedi. Lütfen biraz sonra tekrar deneyin.',
        );
      }
    }
    if (FALLBACK_AI_STATUSES.has(res.status) && usedModel !== FALLBACK_AI_MODEL) {
      await res.arrayBuffer();
      usedModel = FALLBACK_AI_MODEL;
      try {
        res = await requestGemini(usedModel, geminiKey, requestBody, 1);
      } catch (fallbackError) {
        if (!isTimeoutError(fallbackError)) throw fallbackError;
        return failJson(
          'ai_unavailable',
          'Gemini yedek modeli 60 saniye içinde yanıt vermedi. Lütfen biraz sonra tekrar deneyin.',
        );
      }
    }
    if (res.status === 401) {
      return failJson(
        'ai_auth',
        'Gemini API anahtarı kabul edilmedi (401). Supabase Edge Function içindeki GEMINI_API_KEY sırrını geçerli bir Google AI Studio anahtarıyla güncelleyin.',
      );
    }
    if (res.status === 403) {
      return failJson(
        'ai_permission',
        'Gemini API erişimi engellendi (403). Generative Language API etkinliğini ve anahtar kısıtlamalarını kontrol edin.',
      );
    }
    if (res.status === 404) {
      return failJson(
        'ai_model',
        `Gemini modeli bulunamadı (404): "${usedModel}". Supabase GEMINI_MODEL sırrını "gemini-3.8-flash" olarak ayarlayın; "models/" öneki kullanmayın.`,
      );
    }
    if (res.status === 503) {
      return failJson(
        'ai_unavailable',
        `Gemini şu anda yoğun veya geçici olarak kullanılamıyor (503). Otomatik tekrar denemeleri${usedModel !== geminiModel ? ' ve yedek model' : ''} başarısız oldu; lütfen biraz sonra tekrar deneyin.`,
      );
    }
    if (res.status === 429) {
      return failJson(
        'ai_rate_limit',
        'Gemini istek kotası geçici olarak aşıldı (429). Otomatik tekrar denemeler başarısız oldu; kota yenilendiğinde tekrar deneyin.',
      );
    }
    if (FALLBACK_AI_STATUSES.has(res.status) || res.status === 408) {
      return failJson(
        'ai_unavailable',
        `Gemini geçici bir servis hatası verdi (${res.status}). Otomatik tekrar denemeler${usedModel !== geminiModel ? ' ve yedek model' : ''} başarısız oldu; lütfen biraz sonra tekrar deneyin.`,
      );
    }
    if (!res.ok) return failJson('ai', `Yapay zekâ servisi yanıt vermedi (${res.status}).`);

    stage = 'Yapay zekâ yanıtı okunuyor';
    const payload = await res.json();
    const rawText = payload?.candidates?.[0]?.content?.parts
      ?.map((part: any) => (typeof part?.text === 'string' ? part.text : ''))
      .join('') ?? '';
    if (!rawText) return failJson('ai', 'Yapay zekâ servisinden boş yanıt döndü.');

    stage = 'Yapay zekâ yanıtı doğrulanıyor';
    const out = parseModelJson(rawText);
    const list = (x: unknown) =>
      Array.isArray(x) ? x.map((v) => String(v).trim()).filter(Boolean) : [];

    stage = 'Not veritabanına kaydediliyor';
    const note = await db.from('note_archives').upsert({
      id: note_id,
      course_id,
      title,
      clean_markdown: String(out.clean_markdown ?? '').trim(),
      clean_html: String(out.clean_html ?? '').trim() || null,
      key_concepts: list(out.key_concepts),
      exam_highlights: list(out.exam_highlights),
      suggested_actions: list(out.suggested_actions),
    }, { onConflict: 'id' }).select().single();
    if (note.error) throw note.error;

    stage = 'Fotoğraf kayıtları güncelleniyor';
    const deletedPhotos = await db.from('note_photos').delete().eq('note_id', note_id);
    if (deletedPhotos.error) throw deletedPhotos.error;
    const photos = await db.from('note_photos').insert(
      photo_paths.map((storage_path: string, sort_order: number) => ({
        note_id,
        storage_path: String(storage_path),
        sort_order,
      })),
    );
    if (photos.error) {
      await db.from('note_archives').delete().eq('id', note_id);
      throw photos.error;
    }

    return okJson(note.data);
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    console.error(`process-board-notes failed at "${stage}"`, e);
    return failJson('server', `${stage} aşamasında hata oluştu: ${detail}`);
  }
});
