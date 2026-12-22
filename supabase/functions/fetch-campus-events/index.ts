import { createClient } from 'npm:@supabase/supabase-js@2';
import { XMLParser } from 'npm:fast-xml-parser@4';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown) =>
  Response.json(body, { headers: CORS });

const decodeEntities = (s: string) =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, ' ')
    .trim();

const textOf = (v: unknown): string => {
  if (v == null) return '';
  if (typeof v === 'string' || typeof v === 'number') return String(v);
  if (typeof v === 'object') {
    const obj = v as Record<string, unknown>;
    if (typeof obj['#text'] === 'string' || typeof obj['#text'] === 'number') return String(obj['#text']);
    if (typeof obj['@_href'] === 'string') return obj['@_href'];
  }
  return '';
};

const linkOf = (v: unknown): string => {
  if (Array.isArray(v)) {
    const alt = v.find((x) => x && typeof x === 'object' && (x as any)['@_rel'] === 'alternate');
    return textOf(alt ?? v[0]);
  }
  return textOf(v);
};

const parseDate = (v: unknown): string | null => {
  const raw = textOf(v).trim();
  if (!raw) return null;
  const ts = Date.parse(raw);
  return Number.isFinite(ts) ? new Date(ts).toISOString() : null;
};

const cleanText = (v: unknown, max = 500) =>
  decodeEntities(textOf(v).replace(/<[^>]*>/g, ' ')).slice(0, max);

const getSecretKey = (): string | null => {
  const single = Deno.env.get('SUPABASE_SECRET_KEY');
  if (single) return single;
  const mapRaw = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (mapRaw) {
    try {
      const parsed = JSON.parse(mapRaw);
      if (parsed?.default) return String(parsed.default);
    } catch {
      // Geçersiz JSON varsa service_role anahtarına düşülür.
    }
  }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? null;
};

type EventRow = {
  external_url: string;
  title: string;
  description: string;
  starts_at: string | null;
  location: string | null;
};

function parseFeedOrHtml(body: string, baseUrl: string): EventRow[] {
  const trimmed = body.trim();
  const isXml = trimmed.startsWith('<?xml') || /<(rss|feed)\b/i.test(trimmed.slice(0, 500));

  if (isXml) {
    const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@_' });
    const parsed = parser.parse(trimmed);
    const rssItems = parsed?.rss?.channel?.item;
    if (rssItems) {
      return [rssItems].flat().map((i: any) => ({
        external_url: linkOf(i.link || i.guid).trim(),
        title: cleanText(i.title, 200),
        description: cleanText(i.description ?? i['content:encoded'], 500),
        starts_at: parseDate(i.pubDate ?? i['dc:date']),
        location: null,
      })).filter((r) => r.external_url && r.title);
    }
    const atomEntries = parsed?.feed?.entry;
    if (atomEntries) {
      return [atomEntries].flat().map((i: any) => ({
        external_url: linkOf(i.link || i.id).trim(),
        title: cleanText(i.title, 200),
        description: cleanText(i.summary ?? i.content, 500),
        starts_at: parseDate(i.updated ?? i.published),
        location: null,
      })).filter((r) => r.external_url && r.title);
    }
  }

  // HTML duyuru/etkinlik sayfası için güvenli yedek ayrıştırıcı.
  const rows: EventRow[] = [];
  const seen = new Set<string>();
  const anchorRe = /<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = anchorRe.exec(trimmed)) !== null && rows.length < 40) {
    const title = cleanText(m[2], 200);
    if (title.length < 12) continue;
    try {
      const absUrl = new URL(m[1], baseUrl).toString();
      if (!/^https?:\/\//i.test(absUrl) || seen.has(absUrl)) continue;
      seen.add(absUrl);
      rows.push({ external_url: absUrl, title, description: '', starts_at: null, location: null });
    } catch {
      // Geçersiz bağlantı atlanır.
    }
  }
  return rows;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const url = Deno.env.get('SUPABASE_URL');
    const secret = getSecretKey();
    if (!url || !secret) {
      return json({ ok: false, error_code: 'config', message: 'Sunucu yapılandırması eksik; kayıtlı etkinlikler gösteriliyor.' });
    }

    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
    if (!token) {
      return json({ ok: false, error_code: 'auth', message: 'Oturum geçersiz.' });
    }

    const db = createClient(url, secret);
    const { data: userData, error: authError } = await db.auth.getUser(token);
    if (authError || !userData.user) {
      return json({ ok: false, error_code: 'auth', message: 'Oturum geçersiz.' });
    }

    const feedUrl = Deno.env.get('CAMPUS_FEED_URL')?.trim();
    if (!feedUrl) {
      return json({ ok: false, error_code: 'config', message: 'Kampüs duyuru adresi (CAMPUS_FEED_URL) tanımlı değil; kayıtlı etkinlikler gösteriliyor.' });
    }

    const res = await fetch(feedUrl, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error(`feed ${res.status}`);

    const rows = parseFeedOrHtml(await res.text(), feedUrl).slice(0, 50);
    if (rows.length) {
      const { error } = await db.from('campus_events').upsert(rows, { onConflict: 'external_url', ignoreDuplicates: true });
      if (error) throw error;
    }
    return json({ ok: true, data: { count: rows.length }, message: '' });
  } catch (e) {
    console.error(e);
    return json({ ok: false, error_code: 'fetch', message: 'Kampüs sayfasına ulaşılamadı; kayıtlı etkinlikler gösteriliyor.' });
  }
});
