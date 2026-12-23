import { randomUUID } from 'expo-crypto';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Alert, Image, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { getCurrentDayOfWeek, isCurrentLesson, parseLocalDateTime } from '../../src/lib/date';
import { pick, upload, userId } from '../../src/lib/image';
import { supabase } from '../../src/lib/supabase';
import { COLORS, ui } from '../../src/lib/ui';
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
      Alert.alert('İşlem tamamlanamadı', (e as Error).message);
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
      Alert.alert('Yüklenemedi', (e as Error).message);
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
    if (files.error || !files.data.length) return;
    const signed = await supabase.storage
      .from('note-photos')
      .createSignedUrls(
        files.data.map((f) => f.storage_path),
        600,
      );
    if (!signed.error && signed.data) {
      setNotePhotos(signed.data.map((s) => s.signedUrl).filter((u): u is string => Boolean(u)));
    }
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

  const exportPdf = () =>
    run(async () => {
      if (!note) return;
      const res = await generateAndShareNotePdf(note);
      if (res.uploadedPath) {
        setNote({ ...note, pdf_path: res.uploadedPath });
        await load();
      }
      if (res.warning) {
        Alert.alert('Bilgi', res.warning);
      }
    });

  const deleteNote = (target: NoteArchive) => {
    Alert.alert('Not silinsin mi?', `"${target.title}" ve bağlı fotoğraflar silinecek.`, [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: () =>
          run(async () => {
            const files = await supabase
              .from('note_photos')
              .select('storage_path')
              .eq('note_id', target.id);
            const { error } = await supabase.from('note_archives').delete().eq('id', target.id);
            if (error) throw error;
            if (!files.error && files.data.length) {
              await supabase.storage
                .from('note-photos')
                .remove(files.data.map((f) => f.storage_path))
                .catch(() => {});
            }
            if (target.pdf_path) {
              await supabase.storage.from('note-pdfs').remove([target.pdf_path]).catch(() => {});
            }
            if (note?.id === target.id) {
              setNote(null);
              setNotePhotos([]);
            }
            await load();
          }),
      },
    ]);
  };

  const addSuggested = (actionTitle: string, key: string, kind: 'tasks' | 'events') =>
    run(async () => {
      if (!note) return;
      let targetIso: string | null = null;
      if (actionDate.trim()) {
        const parsed = parseLocalDateTime(actionDate);
        if (!parsed) throw new Error('Tarih biçimi geçersiz. Örnek: 2026-12-25 14:30');
        targetIso = parsed.toISOString();
      }
      if (kind === 'events' && !targetIso) {
        throw new Error('Takvime eklemek için tarih girin (örn: 2026-12-25 14:30).');
      }

      const { data, error } =
        kind === 'tasks'
          ? await supabase
              .from('tasks')
              .insert({
                title: actionTitle,
                course_id: note.course_id,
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
      Alert.alert('Eklendi', `${actionTitle}\n${kind === 'tasks' ? 'Görevlere eklendi.' : 'Takvime eklendi.'}`);
    });

  const concepts = Array.isArray(note?.key_concepts) ? note!.key_concepts : [];
  const highlights = Array.isArray(note?.exam_highlights) ? note!.exam_highlights : [];
  const actions = Array.isArray(note?.suggested_actions) ? note!.suggested_actions : [];
  const filteredList = filterCourseId ? list.filter((n) => n.course_id === filterCourseId) : list;
  const courseName = (id: string | null) => courses.find((c) => c.id === id)?.name;

  return (
    <ScrollView
      contentContainerStyle={ui.scroll}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={busy} onRefresh={load} tintColor={COLORS.primary} />}
    >
      <View style={ui.card}>
        <Text style={ui.sectionTitle}>Yeni tahta notu</Text>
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
                        backgroundColor: c.color_hex ?? COLORS.primary,
                        borderColor: c.color_hex ?? COLORS.primary,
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
            style={[ui.outlineButton, { flex: 1 }, busy && ui.buttonDisabled]}
            disabled={busy}
            onPress={() => addPhotos(true)}
          >
            <Text style={ui.outlineButtonText}>Fotoğraf çek</Text>
          </Pressable>
          <Pressable
            style={[ui.outlineButton, { flex: 1 }, busy && ui.buttonDisabled]}
            disabled={busy}
            onPress={() => addPhotos(false)}
          >
            <Text style={ui.outlineButtonText}>Galeriden seç</Text>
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
                  <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>✕</Text>
                </Pressable>
              </View>
            ))}
          </ScrollView>
        )}

        <Pressable
          style={[ui.button, (busy || !photos.length) && ui.buttonDisabled]}
          disabled={busy || !photos.length}
          onPress={analyze}
        >
          <Text style={ui.buttonText}>
            {busy ? 'İşleniyor…' : `Analiz et (${photos.length}/8 fotoğraf)`}
          </Text>
        </Pressable>
      </View>

      {note && (
        <View style={ui.card}>
          <View style={ui.between}>
            <View style={{ flex: 1 }}>
              <Text style={ui.sectionTitle}>{note.title}</Text>
              {!!courseName(note.course_id) && (
                <Text style={ui.subtitle}>{courseName(note.course_id)}</Text>
              )}
            </View>
            {note.pdf_path && (
              <View style={ui.badge}>
                <Text style={ui.badgeText}>PDF yedekli</Text>
              </View>
            )}
          </View>

          <Text style={{ color: COLORS.text, lineHeight: 21 }}>{note.clean_markdown}</Text>

          {concepts.length > 0 && (
            <View style={{ gap: 4 }}>
              <Text style={{ fontWeight: '700', color: COLORS.primaryDark }}>Anahtar kavramlar</Text>
              <View style={ui.row}>
                {concepts.map((c, idx) => (
                  <View key={`${idx}-${c}`} style={ui.badge}>
                    <Text style={ui.badgeText}>{c}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {highlights.length > 0 && (
            <View style={{ gap: 4 }}>
              <Text style={{ fontWeight: '700', color: COLORS.primaryDark }}>Sınavda çıkabilir</Text>
              {highlights.map((h, idx) => (
                <Text key={`${idx}-${h}`} style={{ color: COLORS.text }}>• {h}</Text>
              ))}
            </View>
          )}

          {actions.length > 0 && (
            <View style={{ gap: 6 }}>
              <Text style={{ fontWeight: '700', color: COLORS.primaryDark }}>Önerilen görev / hatırlatma</Text>
              <TextInput
                style={ui.input}
                placeholder="İsteğe bağlı tarih (YYYY-AA-GG SS:DD)"
                placeholderTextColor={COLORS.muted}
                value={actionDate}
                onChangeText={setActionDate}
              />
              {actions.map((a, idx) => {
                const key = `${idx}-${a}`;
                return (
                  <View key={key} style={{ borderTopWidth: 1, borderColor: COLORS.border, paddingTop: 6, gap: 4 }}>
                    <Text style={{ color: COLORS.text, fontWeight: '500' }}>{a}</Text>
                    <View style={ui.row}>
                      <Pressable disabled={busy || addedActions[`${key}-tasks`]} onPress={() => addSuggested(a, key, 'tasks')}>
                        <Text style={ui.link}>
                          {addedActions[`${key}-tasks`] ? '✓ Göreve eklendi' : '+ Göreve ekle'}
                        </Text>
                      </Pressable>
                      <Pressable disabled={busy || addedActions[`${key}-events`]} onPress={() => addSuggested(a, key, 'events')}>
                        <Text style={ui.link}>
                          {addedActions[`${key}-events`] ? '✓ Takvime eklendi' : '+ Takvime ekle'}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {notePhotos.length > 0 && (
            <View style={{ gap: 6 }}>
              <Text style={{ fontWeight: '700', color: COLORS.primaryDark }}>Orijinal tahta fotoğrafları</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {notePhotos.map((u, idx) => (
                  <Image
                    key={`${idx}-${u}`}
                    source={{ uri: u }}
                    style={{ width: 96, height: 96, borderRadius: 8, borderWidth: 1, borderColor: COLORS.border }}
                  />
                ))}
              </ScrollView>
            </View>
          )}

          <View style={ui.row}>
            <Pressable
              style={[ui.button, { flex: 1 }, busy && ui.buttonDisabled]}
              disabled={busy}
              onPress={exportPdf}
            >
              <Text style={ui.buttonText}>PDF oluştur ve paylaş</Text>
            </Pressable>
            <Pressable
              style={[ui.dangerButton, { paddingHorizontal: 14 }]}
              disabled={busy}
              onPress={() => deleteNote(note)}
            >
              <Text style={ui.dangerButtonText}>Sil</Text>
            </Pressable>
          </View>
        </View>
      )}

      <View style={ui.card}>
        <Text style={ui.sectionTitle}>Arşiv ({filteredList.length})</Text>
        {courses.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            <Pressable
              style={[ui.chip, !filterCourseId && ui.chipActive]}
              onPress={() => setFilterCourseId(null)}
            >
              <Text style={[ui.chipText, !filterCourseId && ui.chipTextActive]}>Tümü</Text>
            </Pressable>
            {courses.map((c) => {
              const active = filterCourseId === c.id;
              return (
                <Pressable
                  key={c.id}
                  style={[ui.chip, active && ui.chipActive]}
                  onPress={() => setFilterCourseId(active ? null : c.id)}
                >
                  <Text style={[ui.chipText, active && ui.chipTextActive]}>{c.name}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        {filteredList.length ? (
          filteredList.map((n) => (
            <Pressable
              key={n.id}
              onPress={() => openNote(n)}
              style={{
                borderTopWidth: 1,
                borderColor: COLORS.border,
                paddingTop: 8,
                gap: 2,
              }}
            >
              <View style={ui.between}>
                <Text style={{ fontWeight: '600', color: COLORS.text, flex: 1 }}>{n.title}</Text>
                {n.pdf_path && (
                  <View style={ui.badge}>
                    <Text style={ui.badgeText}>PDF</Text>
                  </View>
                )}
              </View>
              {!!courseName(n.course_id) && (
                <Text style={ui.subtitle}>{courseName(n.course_id)}</Text>
              )}
            </Pressable>
          ))
        ) : (
          <Text style={ui.subtitle}>Bu filtrede kayıtlı not yok.</Text>
        )}
      </View>
    </ScrollView>
  );
}
