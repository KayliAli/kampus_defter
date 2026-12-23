import { createClient } from 'npm:@supabase/supabase-js@2';
import { XMLParser } from 'npm:fast-xml-parser@4';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
type CampusSource =
  | {
      provider: 'inonu-announcements';
      label: string;
      apiUrl: string;
      websiteUrl: string;
      unit: string;
      locale: string;
    }
  | {
      provider: 'feed';
      label: string;
      feedUrl: string;
    };

const CAMPUS_SOURCES: Record<string, CampusSource> = {
  'malatya-inonu-muhendislik': {
    provider: 'inonu-announcements',
    label: 'Malatya, İnönü Üniversitesi',
    apiUrl: 'https://panel.inonu.edu.tr/servlet/announcement',
    websiteUrl: 'https://www.inonu.edu.tr/',
    unit: 'muhendislik',
    locale: 'tr',
  },
};
const DEFAULT_CAMPUS_SOURCE_ID = 'malatya-inonu-muhendislik';
const ANNOUNCEMENTS_PER_PAGE = 10;
const MAX_ANNOUNCEMENT_PAGES = 5;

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
  description: string | null;
  starts_at: string | null;
  source_updated_at?: string | null;
  location: string | null;
};

type InonuAnnouncement = {
  id?: string | number;
  title?: string;
  updated?: string;
};

const parseInonuDate = (value: unknown): string | null => {
  const raw = textOf(value).trim();
  if (!raw) return null;
  const normalized = /^\d{4}-\d{2}-\d{2}\s/.test(raw) ? `${raw.replace(' ', 'T')}+03:00` : raw;
  const timestamp = Date.parse(normalized);
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null;
};

const slugify = (value: string) =>
  value
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 120);

async function fetchInonuAnnouncements(source: Extract<CampusSource, { provider: 'inonu-announcements' }>): Promise<EventRow[]> {
  const announcements: EventRow[] = [];

  for (let page = 1; page <= MAX_ANNOUNCEMENT_PAGES; page += 1) {
    const url = new URL(source.apiUrl);
    url.searchParams.set('type', 'list');
    url.searchParams.set('lang', source.locale);
    url.searchParams.set('page', String(page));
    url.searchParams.set('unit', source.unit);

    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error(`announcement API ${response.status}`);

    const payload: unknown = await response.json();
    if (!Array.isArray(payload)) throw new Error('Invalid announcement API response');
    const items = payload as InonuAnnouncement[];

    for (const item of items) {
      const id = String(item.id ?? '').trim();
      const title = cleanText(item.title, 200);
      if (!/^\d+$/.test(id) || !title) continue;

      const detailUrl = new URL(
        `${source.unit}/duyuru/${id}/${slugify(title) || `duyuru-${id}`}`,
        source.websiteUrl,
      );
      announcements.push({
        external_url: detailUrl.toString(),
        title,
        description: null,
        starts_at: null,
        source_updated_at: parseInonuDate(item.updated),
        location: null,
      });
    }

    if (items.length < ANNOUNCEMENTS_PER_PAGE) break;
  }

  return announcements.slice(0, ANNOUNCEMENTS_PER_PAGE * MAX_ANNOUNCEMENT_PAGES);
}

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
        source_updated_at: null,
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
        source_updated_at: null,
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
      rows.push({ external_url: absUrl, title, description: '', starts_at: null, source_updated_at: null, location: null });
    } catch {
      // Geçersiz bağlantı atlanır.
    }
  }
  return rows;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    let body: unknown = {};
    if (req.body) {
      try {
        body = await req.json();
      } catch {
        return json({ ok: false, error_code: 'request', message: 'Etkinlik kaynağı seçimi okunamadı.' });
      }
    }
    const sourceId =
      body && typeof body === 'object' && !Array.isArray(body) && 'source_id' in body
        ? (body as { source_id?: unknown }).source_id
        : DEFAULT_CAMPUS_SOURCE_ID;
    if (typeof sourceId !== 'string' || !Object.prototype.hasOwnProperty.call(CAMPUS_SOURCES, sourceId)) {
      return json({ ok: false, error_code: 'source', message: 'Seçilen kampüs etkinlik kaynağı desteklenmiyor.' });
    }
    const source = CAMPUS_SOURCES[sourceId];
    if (!source) {
      return json({ ok: false, error_code: 'source', message: 'Seçilen kampüs etkinlik kaynağı desteklenmiyor.' });
    }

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

    const fetchedAt = new Date().toISOString();
    const fetchedRows = source.provider === 'inonu-announcements'
      ? await fetchInonuAnnouncements(source)
      : await (async () => {
          const response = await fetch(source.feedUrl, { signal: AbortSignal.timeout(15000) });
          if (!response.ok) throw new Error(`feed ${response.status}`);
          return parseFeedOrHtml(await response.text(), source.feedUrl).slice(0, 50);
        })();
    const rows = fetchedRows.map((row) => ({ ...row, source_id: sourceId, fetched_at: fetchedAt }));
    if (rows.length) {
      const { error } = await db.from('campus_events').upsert(rows, { onConflict: 'external_url' });
      if (error) throw error;
    }
    return json({ ok: true, data: { count: rows.length }, message: '' });
  } catch (e) {
    console.error(e);
    return json({ ok: false, error_code: 'fetch', message: 'Kampüs sayfasına ulaşılamadı; kayıtlı etkinlikler gösteriliyor.' });
  }
});
