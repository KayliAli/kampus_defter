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

  const html = `<!doctype html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 24px; color: #13241F; line-height: 1.5; }
    h1 { color: #173F35; border-bottom: 2px solid #2F6F5E; padding-bottom: 8px; margin-top: 0; }
    h2, h3, h4 { color: #173F35; margin-top: 18px; margin-bottom: 6px; }
    ul { padding-left: 20px; margin: 6px 0; }
    p { margin: 8px 0; }
    code { background: #E8F2EE; padding: 1px 4px; border-radius: 4px; }
    .box { background: #F7FAF8; border: 1px solid #CBD7D2; border-radius: 8px; padding: 12px; margin-top: 14px; }
    .thumbs { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 12px; }
    .thumbs img { width: 150px; height: 150px; object-fit: cover; border-radius: 6px; border: 1px solid #CBD7D2; }
  </style>
</head>
<body>
  <h1>${escapeHtml(note.title || 'Ders Notu')}</h1>
  ${markdownToHtml(note.clean_markdown ?? '')}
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
