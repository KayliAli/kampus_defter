import { createClient } from 'npm:@supabase/supabase-js@2';
import { encodeBase64 } from 'jsr:@std/encoding@1/base64';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const okJson = (data: unknown, message = '') =>
  Response.json({ ok: true, data, message }, { headers: CORS });

const failJson = (error_code: string, message: string) =>
  Response.json({ ok: false, error_code, message }, { headers: CORS });

function parseModelJson(raw: string): Record<string, unknown> {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const parsed = JSON.parse(cleaned);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Geçersiz JSON nesnesi');
  }
  return parsed as Record<string, unknown>;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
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
    const geminiModel = Deno.env.get('GEMINI_MODEL')?.trim() || 'gemini-2.5-flash';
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
      '{"clean_markdown": string (başlıklar ve madde işaretleriyle düzenli ders notu), ' +
      '"key_concepts": string[] (anahtar kavramlar), ' +
      '"exam_highlights": string[] (sınavda çıkabilir odak noktaları), ' +
      '"suggested_actions": string[] (kısa, uygulanabilir çalışma görevleri veya hatırlatma önerileri)}';

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel)}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }, ...images] }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
        signal: AbortSignal.timeout(60000),
      },
    );
    if (!res.ok) return failJson('ai', `Yapay zekâ servisi yanıt vermedi (${res.status}).`);

    const payload = await res.json();
    const rawText = payload?.candidates?.[0]?.content?.parts
      ?.map((part: any) => (typeof part?.text === 'string' ? part.text : ''))
      .join('') ?? '';
    if (!rawText) return failJson('ai', 'Yapay zekâ servisinden boş yanıt döndü.');

    const out = parseModelJson(rawText);
    const list = (x: unknown) =>
      Array.isArray(x) ? x.map((v) => String(v).trim()).filter(Boolean) : [];

    const note = await db.from('note_archives').upsert({
      id: note_id,
      course_id,
      title,
      clean_markdown: String(out.clean_markdown ?? '').trim(),
      key_concepts: list(out.key_concepts),
      exam_highlights: list(out.exam_highlights),
      suggested_actions: list(out.suggested_actions),
    }, { onConflict: 'id' }).select().single();
    if (note.error) throw note.error;

    await db.from('note_photos').delete().eq('note_id', note_id);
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
    console.error(e);
    return failJson('server', 'Not işlenemedi, tekrar deneyin.');
  }
});
