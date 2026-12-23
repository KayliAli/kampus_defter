import { randomUUID } from 'expo-crypto';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { DateTimePickerField } from '../../src/components/calendar';
import { getCurrentDayOfWeek, isCurrentLesson, parseLocalDateTime } from '../../src/lib/date';
import { feedback } from '../../src/lib/feedback';
import { pick, upload, userId } from '../../src/lib/image';
import { supabase } from '../../src/lib/supabase';
import { useTheme } from '../../src/lib/theme';
import { COLORS, ui } from '../../src/lib/ui';
import { TabSwipeView } from '../../src/components/tab-swipe-view';
import { schedule } from '../../src/services/notifications';
import { generateAndShareNotePdf } from '../../src/services/pdf';
import type { ApiResponse, Course, NoteArchive, ScheduleItem } from '../../src/types/models';

async function getFunctionErrorMessage(error: Error): Promise<string> {
  if (!(error instanceof FunctionsHttpError) || !(error.context instanceof Response)) {
    return error.message;
  }

  const response = error.context;
  const body = await response.clone().text();
  if (!body) return `Edge Function HTTP ${response.status}`;

  try {
    const payload = JSON.parse(body) as { message?: unknown; error?: unknown };
    if (typeof payload.message === 'string') return payload.message;
    if (typeof payload.error === 'string') return payload.error;
  } catch {
    return `Edge Function HTTP ${response.status}: ${body.slice(0, 400)}`;
  }

  return `Edge Function HTTP ${response.status}: ${body.slice(0, 400)}`;
}

export default function Notes() {
  useTheme();
  const [courses, setCourses] = useState<Course[]>([]);
  const [suggestedCourseId, setSuggestedCourseId] = useState<string | null>(null);
  const [list, setList] = useState<NoteArchive[]>([]);
  const [filterCourseId, setFilterCourseId] = useState<string | null>(null);
  const [note, setNote] = useState<NoteArchive | null>(null);
  const [notePhotos, setNotePhotos] = useState<string[]>([]);
  const [course, setCourse] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [actionDate, setActionDate] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [addedActions, setAddedActions] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const autoSuggestedRef = useRef(false);

  const run = async (job: () => Promise<void>) => {
    setBusy(true);
    try {
      await job();
    } catch (e) {
      feedback.show('İşlem tamamlanamadı', (e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const day = getCurrentDayOfWeek();
      const [c, n, sched] = await Promise.all([
        supabase.from('courses').select('*').order('name'),
        supabase.from('note_archives').select('*').order('created_at', { ascending: false }),
        supabase
          .from('schedule_items')
          .select('id,course_id,day_of_week,start_time,end_time,room')
          .eq('day_of_week', day),
      ]);
      if (c.error || n.error) throw c.error ?? n.error;
      setCourses((c.data ?? []) as Course[]);
      setList((n.data ?? []) as NoteArchive[]);

      const activeLesson = ((sched.data ?? []) as ScheduleItem[]).find((s) =>
        isCurrentLesson(s.start_time, s.end_time),
      );
      setSuggestedCourseId(activeLesson?.course_id ?? null);
      if (activeLesson?.course_id && !autoSuggestedRef.current) {
        autoSuggestedRef.current = true;
        setCourse((prev) => prev ?? activeLesson.course_id);
      }
    } catch (e) {
      feedback.show('Yüklenemedi', (e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const openNote = async (selected: NoteArchive) => {
    setNote(selected);
    setNotePhotos([]);
    setAddedActions({});
    const files = await supabase
      .from('note_photos')
      .select('storage_path')
      .eq('note_id', selected.id)
      .order('sort_order');
    if (files.error) throw files.error;
    if (!files.data.length) return;
    const signed = await supabase.storage
      .from('note-photos')
      .createSignedUrls(
        files.data.map((f) => f.storage_path),
        600,
      );
    if (signed.error) throw signed.error;
    setNotePhotos(signed.data.map((s) => s.signedUrl).filter((u): u is string => Boolean(u)));
  };

  const addPhotos = (camera: boolean) =>
    run(async () => {
      if (photos.length >= 8) {
        throw new Error('Tek seferde en fazla 8 fotoğraf ekleyebilirsiniz.');
      }
      const uris = await pick(camera, true);
      if (uris.length) setPhotos((p) => [...p, ...uris].slice(0, 8));
    });

  const analyze = () =>
    run(async () => {
      if (!photos.length) throw new Error('En az bir tahta fotoğrafı ekleyin.');
      const id = randomUUID();
      const uid = await userId();
      const paths = photos.map((_, i) => `${uid}/${id}/${i + 1}.jpg`);
      const uploaded: string[] = [];

      try {
        for (let i = 0; i < photos.length; i++) {
          await upload('note-photos', paths[i], photos[i]);
          uploaded.push(paths[i]);
        }
        const { data, error } = await supabase.functions.invoke<ApiResponse<NoteArchive>>(
          'process-board-notes',
          {
            body: {
              note_id: id,
              course_id: course,
              title: title.trim() || 'Ders notu',
              photo_paths: paths,
            },
          },
        );
        if (error) throw new Error(await getFunctionErrorMessage(error));
        if (!data?.ok || !data.data) {
          throw new Error(data?.message ?? 'Not analiz edilemedi.');
        }
        setPhotos([]);
        setTitle('');
        await load();
        await openNote(data.data);
      } catch (e) {
        if (uploaded.length) {
          await supabase.storage.from('note-photos').remove(uploaded).catch(() => {});
        }
        throw e;
      }
    });

  const exportPdf = (target: NoteArchive) =>
    run(async () => {
      const res = await generateAndShareNotePdf(target);
      if (res.uploadedPath) {
        setNote((current) =>
          current?.id === target.id ? { ...current, pdf_path: res.uploadedPath } : current,
        );
        await load();
      }
      if (res.warning) {
        feedback.show('Bilgi', res.warning, 'warning');
      } else {
        feedback.show('PDF hazır', 'Not PDF olarak paylaşıldı.', 'success');
      }
    });

  const deleteNote = async (target: NoteArchive) => {
    const confirmed = await feedback.confirm(
      'Not silinsin mi?',
      `"${target.title}" ve bağlı fotoğraflar silinecek.`,
      { confirmLabel: 'Sil', destructive: true },
    );
    if (!confirmed) return;
    await run(async () => {
      const files = await supabase
        .from('note_photos')
        .select('storage_path')
        .eq('note_id', target.id);
      if (files.error) throw files.error;
      const { error } = await supabase.from('note_archives').delete().eq('id', target.id);
      if (error) throw error;
      if (files.data.length) {
        const { error: removeError } = await supabase.storage
          .from('note-photos')
          .remove(files.data.map((f) => f.storage_path));
        if (removeError) throw removeError;
      }
      if (target.pdf_path) {
        const { error: removePdfError } = await supabase.storage.from('note-pdfs').remove([target.pdf_path]);
        if (removePdfError) throw removePdfError;
      }
      if (note?.id === target.id) {
        setNote(null);
        setNotePhotos([]);
      }
      await load();
    });
  };

  const addSuggested = (target: NoteArchive, actionTitle: string, key: string, kind: 'tasks' | 'events') =>
    run(async () => {
      let targetIso: string | null = null;
      if (actionDate.trim()) {
        const parsed = parseLocalDateTime(actionDate);
        if (!parsed) throw new Error('Seçilen tarih geçersiz. Tarih seçiciyi yeniden deneyin.');
        targetIso = parsed.toISOString();
      }
      if (kind === 'events' && !targetIso) {
        throw new Error('Takvime eklemek için bir tarih seçin.');
      }

      const { data, error } =
        kind === 'tasks'
          ? await supabase
              .from('tasks')
              .insert({
                title: actionTitle,
                course_id: target.course_id,
                due_at: targetIso,
                source: 'note',
              })
              .select()
              .single()
          : await supabase
              .from('events')
              .insert({
                title: actionTitle,
                starts_at: targetIso!,
                source: 'note',
              })
              .select()
              .single();
      if (error) throw error;
      const notifId = await schedule(actionTitle, targetIso);
      if (notifId) {
        await supabase.from(kind).update({ notification_id: notifId }).eq('id', data.id);
      }
      setAddedActions((prev) => ({ ...prev, [`${key}-${kind}`]: true }));
      feedback.show(
        'Eklendi',
        `${actionTitle} · ${kind === 'tasks' ? 'Görevlere eklendi.' : 'Takvime eklendi.'}`,
        'success',
      );
    });

  const filteredList = filterCourseId ? list.filter((n) => n.course_id === filterCourseId) : list;
  const courseName = (id: string | null) => courses.find((c) => c.id === id)?.name;
  const renderExpandedNote = (target: NoteArchive) => {
    const concepts = Array.isArray(target.key_concepts) ? target.key_concepts : [];
    const highlights = Array.isArray(target.exam_highlights) ? target.exam_highlights : [];
    const actions = Array.isArray(target.suggested_actions) ? target.suggested_actions : [];
    const photosForNote = note?.id === target.id ? notePhotos : [];

    return (
      <View style={{ borderTopWidth: 1, borderColor: COLORS.border, paddingTop: 12, gap: 12 }}>
        <Text style={{ color: COLORS.text, lineHeight: 21 }}>{target.clean_markdown}</Text>

        {concepts.length > 0 && (
          <View style={{ gap: 5 }}>
            <Text style={{ fontWeight: '700', color: COLORS.notesAccent }}>Anahtar kavramlar</Text>
            <View style={ui.row}>
              {concepts.map((concept, idx) => (
                <View key={`${idx}-${concept}`} style={[ui.badge, { backgroundColor: COLORS.notesSoft }]}>
                  <Text style={[ui.badgeText, { color: COLORS.notesAccent }]}>{concept}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {highlights.length > 0 && (
          <View style={{ gap: 5 }}>
            <Text style={{ fontWeight: '700', color: COLORS.notesAccent }}>Sınavda çıkabilir</Text>
            {highlights.map((highlight, idx) => (
              <Text key={`${idx}-${highlight}`} style={{ color: COLORS.text }}>• {highlight}</Text>
            ))}
          </View>
        )}

        {actions.length > 0 && (
          <View style={{ gap: 8 }}>
            <Text style={{ fontWeight: '700', color: COLORS.notesAccent }}>Önerilen görev / hatırlatma</Text>
            <DateTimePickerField
              value={actionDate}
              onChange={setActionDate}
              placeholder="İsteğe bağlı tarih seç"
              accentColor={COLORS.notesAction}
              allowClear
            />
            {actions.map((action, idx) => {
              const key = `${idx}-${action}`;
              return (
                <View key={key} style={{ borderTopWidth: 1, borderColor: COLORS.border, paddingTop: 8, gap: 4 }}>
                  <Text style={{ color: COLORS.text, fontWeight: '500' }}>{action}</Text>
                  <View style={ui.row}>
                    <Pressable disabled={busy || addedActions[`${key}-tasks`]} onPress={() => addSuggested(target, action, key, 'tasks')}>
                      <Text style={[ui.link, { color: COLORS.notesAccent, textAlign: 'left' }]}>
                        {addedActions[`${key}-tasks`] ? '✓ Göreve eklendi' : '+ Göreve ekle'}
                      </Text>
                    </Pressable>
                    <Pressable disabled={busy || addedActions[`${key}-events`]} onPress={() => addSuggested(target, action, key, 'events')}>
                      <Text style={[ui.link, { color: COLORS.notesAccent, textAlign: 'left' }]}>
                        {addedActions[`${key}-events`] ? '✓ Takvime eklendi' : '+ Takvime ekle'}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {photosForNote.length > 0 && (
          <View style={{ gap: 6 }}>
            <Text style={{ fontWeight: '700', color: COLORS.notesAccent }}>Orijinal tahta fotoğrafları</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {photosForNote.map((uri, idx) => (
                <Image
                  key={`${idx}-${uri}`}
                  source={{ uri }}
                  style={{ width: 96, height: 96, borderRadius: 8, borderWidth: 1, borderColor: COLORS.border }}
                />
              ))}
            </ScrollView>
          </View>
        )}

        <View style={ui.row}>
          <Pressable
            style={[ui.button, { flex: 1, backgroundColor: COLORS.notesAction }, busy && ui.buttonDisabled]}
            disabled={busy}
            onPress={() => exportPdf(target)}
          >
            <Text style={ui.buttonText}>PDF oluştur ve paylaş</Text>
          </Pressable>
          <Pressable
            style={[ui.dangerButton, { paddingHorizontal: 14 }]}
            disabled={busy}
            onPress={() => void deleteNote(target)}
          >
            <Text style={ui.dangerButtonText}>Sil</Text>
          </Pressable>
        </View>
      </View>
    );
  };

  return (
    <TabSwipeView>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView
        contentContainerStyle={[ui.scroll, { backgroundColor: COLORS.notesSurface }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={<RefreshControl refreshing={busy} onRefresh={load} tintColor={COLORS.notesAccent} />}
      >
      <View style={[ui.card, { borderTopWidth: 3, borderTopColor: COLORS.notesAccent }]}>
        <Text style={[ui.sectionTitle, { color: COLORS.notesAccent }]}>Yeni tahta notu</Text>
        <TextInput
          style={ui.input}
          placeholder="Not başlığı (örn: 4. Hafta Türev Uygulamaları)"
          placeholderTextColor={COLORS.muted}
          value={title}
          onChangeText={setTitle}
        />

        {courses.length > 0 && (
          <View style={{ gap: 6 }}>
            <Text style={ui.subtitle}>Ders klasörü (isteğe bağlı)</Text>
            <View style={ui.row}>
              {courses.map((c) => {
                const selected = course === c.id;
                const isSuggested = suggestedCourseId === c.id;
                return (
                  <Pressable
                    key={c.id}
                    style={[
                      ui.chip,
                      selected && {
                        backgroundColor: c.color_hex ?? COLORS.notesAction,
                        borderColor: c.color_hex ?? COLORS.notesAccent,
                      },
                    ]}
                    onPress={() => setCourse(selected ? null : c.id)}
                  >
                    <Text style={[ui.chipText, selected && ui.chipTextActive]}>
                      {c.name}
                      {isSuggested ? ' • Şu an' : ''}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}

        <View style={ui.row}>
          <Pressable
            style={[
              ui.outlineButton,
              { flex: 1, borderColor: COLORS.notesAccent },
              busy && ui.buttonDisabled,
            ]}
            disabled={busy}
            onPress={() => addPhotos(true)}
          >
            <Text style={[ui.outlineButtonText, { color: COLORS.notesAccent }]}>Fotoğraf çek</Text>
          </Pressable>
          <Pressable
            style={[
              ui.outlineButton,
              { flex: 1, borderColor: COLORS.notesAccent },
              busy && ui.buttonDisabled,
            ]}
            disabled={busy}
            onPress={() => addPhotos(false)}
          >
            <Text style={[ui.outlineButtonText, { color: COLORS.notesAccent }]}>Galeriden seç</Text>
          </Pressable>
        </View>

        {photos.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {photos.map((uri, idx) => (
              <View key={`${uri}-${idx}`} style={{ position: 'relative' }}>
                <Image
                  source={{ uri }}
                  style={{ width: 78, height: 78, borderRadius: 8, borderWidth: 1, borderColor: COLORS.border }}
                />
                <Pressable
                  onPress={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                  style={{
                    position: 'absolute',
                    top: -6,
                    right: -6,
                    backgroundColor: COLORS.danger,
                    width: 22,
                    height: 22,
                    borderRadius: 11,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ color: COLORS.surface, fontSize: 12, fontWeight: '700' }}>✕</Text>
                </Pressable>
              </View>
            ))}
          </ScrollView>
        )}

        <Pressable
          style={[
            ui.button,
            { backgroundColor: COLORS.notesAction },
            (busy || !photos.length) && ui.buttonDisabled,
          ]}
          disabled={busy || !photos.length}
          onPress={analyze}
        >
          <Text style={ui.buttonText}>
            {busy ? 'İşleniyor…' : `Analiz et (${photos.length}/8 fotoğraf)`}
          </Text>
        </Pressable>
      </View>

      <View style={ui.card}>
        <Text style={[ui.sectionTitle, { color: COLORS.notesAccent }]}>Arşiv ({filteredList.length})</Text>
        {courses.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            <Pressable
              style={[
                ui.chip,
                !filterCourseId && { backgroundColor: COLORS.notesAction, borderColor: COLORS.notesAccent },
              ]}
              onPress={() => setFilterCourseId(null)}
            >
              <Text style={[ui.chipText, !filterCourseId && ui.chipTextActive]}>Tümü</Text>
            </Pressable>
            {courses.map((c) => {
              const active = filterCourseId === c.id;
              return (
                <Pressable
                  key={c.id}
                  style={[
                    ui.chip,
                    active && { backgroundColor: COLORS.notesAction, borderColor: COLORS.notesAccent },
                  ]}
                  onPress={() => setFilterCourseId(active ? null : c.id)}
                >
                  <Text style={[ui.chipText, active && ui.chipTextActive]}>{c.name}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        {filteredList.length ? (
          filteredList.map((n) => {
            const expanded = note?.id === n.id;
            return (
              <View
                key={n.id}
                style={{
                  borderTopWidth: 1,
                  borderColor: COLORS.border,
                  paddingTop: 10,
                  gap: 8,
                  borderLeftWidth: expanded ? 3 : 0,
                  borderLeftColor: COLORS.notesAccent,
                  paddingLeft: expanded ? 10 : 0,
                }}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded }}
                  onPress={() => {
                    if (expanded) {
                      setNote(null);
                      setNotePhotos([]);
                      setAddedActions({});
                      setActionDate('');
                    } else {
                      setActionDate('');
                      void run(async () => openNote(n));
                    }
                  }}
                  style={ui.between}
                >
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={{ fontWeight: '700', color: COLORS.text }}>{n.title}</Text>
                    {!!courseName(n.course_id) && (
                      <Text style={ui.subtitle}>{courseName(n.course_id)}</Text>
                    )}
                    {!!n.clean_markdown && (
                      <Text style={ui.subtitle} numberOfLines={expanded ? undefined : 2}>
                        {n.clean_markdown}
                      </Text>
                    )}
                  </View>
                  <View style={[ui.row, { flexWrap: 'nowrap' }]}>
                    {n.pdf_path && (
                      <View style={[ui.badge, { backgroundColor: COLORS.notesSoft }]}>
                        <Text style={[ui.badgeText, { color: COLORS.notesAccent }]}>PDF</Text>
                      </View>
                    )}
                    <Text style={{ color: COLORS.notesAccent, fontSize: 18, fontWeight: '700', paddingHorizontal: 4 }}>
                      {expanded ? '−' : '+'}
                    </Text>
                  </View>
                </Pressable>
                {expanded && note && renderExpandedNote(n)}
              </View>
            );
          })
        ) : (
          <Text style={ui.subtitle}>Bu filtrede kayıtlı not yok.</Text>
        )}
      </View>
      </ScrollView>
    </KeyboardAvoidingView>
    </TabSwipeView>
  );
}
