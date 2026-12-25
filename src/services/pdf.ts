import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { upload, userId } from '../lib/image';
import { escapeHtml, markdownToHtml } from '../lib/markdown';
import { supabase } from '../lib/supabase';
import type { NoteArchive } from '../types/models';

export type PdfExportResult = {
  uri: string;
  uploadedPath: string | null;
  warning: string;
};

function sanitizeNoteHtml(html: string): string {
  if (!html.trim()) return '';

  return html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(\/?)(script|style|iframe|object|embed|svg|math)[^>]*>/gi, '')
    .replace(/\son[a-z]+\s*=("[^"]*"|'[^']*'|[^ >]+)/gi, '')
    .replace(/\s(?:href|src|style)\s*=("[^"]*"|'[^']*'|[^ >]+)/gi, '')
    .replace(/<(?!\/?(?:h1|h2|h3|h4|p|div|span|strong|em|b|i|u|br|hr|ul|ol|li|table|thead|tbody|tr|th|td|blockquote|pre|code|sub|sup)\b)[^>]*>/gi, '')
    .replace(/\s(?:id|data-[a-z-]+)\s*=("[^"]*"|'[^']*'|[^ >]+)/gi, '')
    .trim();
}

export async function generateAndShareNotePdf(note: NoteArchive): Promise<PdfExportResult> {
  const files = await supabase
    .from('note_photos')
    .select('storage_path')
    .eq('note_id', note.id)
    .order('sort_order');
  if (files.error) throw files.error;

  let photoUrls: string[] = [];
  if (files.data.length) {
    const signed = await supabase.storage
      .from('note-photos')
      .createSignedUrls(
        files.data.map((f) => f.storage_path),
        600,
      );
    if (!signed.error && signed.data) {
      photoUrls = signed.data.map((s) => s.signedUrl).filter((u): u is string => Boolean(u));
    }
  }

  const concepts = Array.isArray(note.key_concepts) ? note.key_concepts : [];
  const highlights = Array.isArray(note.exam_highlights) ? note.exam_highlights : [];
  const actions = Array.isArray(note.suggested_actions) ? note.suggested_actions : [];
  const cleanHtml = sanitizeNoteHtml(note.clean_html ?? '');
  const noteContent = cleanHtml || markdownToHtml(note.clean_markdown ?? '');

  const html = `<!doctype html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <style>
    @page { size: A4; margin: 14mm 16mm 16mm; }
    * { box-sizing: border-box; }
    body { font-family: "Noto Serif", "Times New Roman", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #18251F; line-height: 1.55; font-size: 11pt; }
    .document-title { color: #173F35; border-bottom: 2px solid #2F6F5E; padding-bottom: 9px; margin: 0 0 16px; font-size: 24pt; page-break-after: avoid; }
    .note-content { text-align: left; }
    h1, h2, h3, h4 { color: #173F35; margin: 16pt 0 6pt; page-break-after: avoid; }
    h1 { font-size: 18pt; } h2 { font-size: 15pt; } h3 { font-size: 13pt; } h4 { font-size: 11.5pt; }
    p { margin: 6pt 0; orphans: 3; widows: 3; }
    ul, ol { padding-left: 22pt; margin: 5pt 0 8pt; }
    li { margin: 2pt 0; }
    table { width: 100%; border-collapse: collapse; margin: 10pt 0; page-break-inside: avoid; }
    th { background: #E8F2EE; color: #173F35; }
    th, td { border: 1px solid #B8C8C1; padding: 6pt 8pt; vertical-align: top; }
    blockquote { border-left: 4px solid #70A391; margin: 10pt 0; padding: 6pt 10pt; background: #F4F8F6; }
    pre, code { font-family: "Noto Sans Mono", Consolas, monospace; background: #EEF4F1; }
    code { padding: 1pt 3pt; border-radius: 3pt; }
    pre { padding: 8pt; white-space: pre-wrap; page-break-inside: avoid; }
    .formula-inline { display: inline; padding: 0 2pt; }
    .formula-block, .mjx-block { display: block; text-align: center; margin: 10pt auto; padding: 6pt; page-break-inside: avoid; }
    .box { background: #F7FAF8; border: 1px solid #CBD7D2; border-left: 4px solid #4D8271; border-radius: 6pt; padding: 10pt 12pt; margin-top: 12pt; page-break-inside: avoid; }
    .box h3 { margin-top: 0; }
    .section { page-break-before: always; }
    .thumbs { display: block; margin-top: 8pt; }
    .thumbs img { display: block; width: 100%; max-height: 210mm; object-fit: contain; margin: 0 0 10pt; border: 1px solid #CBD7D2; border-radius: 4pt; page-break-inside: avoid; }
  </style>
  <script>
    window.MathJax={tex:{inlineMath:[['$','$'],['\\\\(','\\\\)']],displayMath:[['$$','$$'],['\\\\[','\\\\]']]},svg:{fontCache:'global'}};
  </script>
  <script src="https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-svg.js"></script>
</head>
<body>
  <h1 class="document-title">${escapeHtml(note.title || 'Ders Notu')}</h1>
  <main class="note-content">${noteContent}</main>
  ${concepts.length ? `<div class="box"><h3>Anahtar Kavramlar</h3><ul>${concepts.map((c) => `<li>${escapeHtml(c)}</li>`).join('')}</ul></div>` : ''}
  ${highlights.length ? `<div class="box"><h3>Sınavda Çıkabilir</h3><ul>${highlights.map((h) => `<li>${escapeHtml(h)}</li>`).join('')}</ul></div>` : ''}
  ${actions.length ? `<div class="box"><h3>Önerilen Görevler</h3><ul>${actions.map((a) => `<li>${escapeHtml(a)}</li>`).join('')}</ul></div>` : ''}
  ${photoUrls.length ? `<h3>Orijinal Tahta Fotoğrafları</h3><div class="thumbs">${photoUrls.map((u) => `<img src="${escapeHtml(u)}" alt="Tahta fotoğrafı" />`).join('')}</div>` : ''}
</body>
</html>`;

  const { base64 } = await Print.printToFileAsync({ html, base64: true });
  if (!base64) throw new Error('PDF dosyası paylaşım için okunamadı.');

  const shareFile = new File(Paths.cache, `note-${note.id}-${Date.now()}.pdf`);
  await shareFile.write(base64, { encoding: 'base64' });
  const uri = shareFile.uri;

  let uploadedPath: string | null = null;
  let warning = '';
  try {
    const uid = await userId();
    const path = `${uid}/${note.id}.pdf`;
    await upload('note-pdfs', path, uri, 'application/pdf');
    const { error } = await supabase.from('note_archives').update({ pdf_path: path }).eq('id', note.id);
    if (error) throw error;
    uploadedPath = path;
  } catch {
    warning = 'PDF oluşturuldu ancak bulut yedeklemesi yapılamadı.';
  }

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf' });
  } else {
    warning = warning
      ? `${warning} Bu cihazda paylaşım özelliği kullanılamıyor.`
      : 'PDF oluşturuldu; bu cihazda paylaşım özelliği kullanılamıyor.';
  }

  return { uri, uploadedPath, warning };
}
