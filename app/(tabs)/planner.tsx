import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  Platform,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  DAY_NAMES,
  SHORT_DAY_NAMES,
  formatLocalDateTime,
  formatTurkishDateTime,
  isValidHexColor,
  isValidTime,
  normalizeTime,
  parseLocalDateTime,
  timeToMinutes,
} from '../../src/lib/date';
import { DateTimePickerField } from '../../src/components/calendar';
import { TabSwipeView } from '../../src/components/tab-swipe-view';
import { feedback } from '../../src/lib/feedback';
import { pick, upload, userId } from '../../src/lib/image';
import { supabase } from '../../src/lib/supabase';
import { useTheme } from '../../src/lib/theme';
import { COLORS, ui } from '../../src/lib/ui';
import { cancel, schedule } from '../../src/services/notifications';
import type { Course, ScheduleItem, TaskItem } from '../../src/types/models';

const TABS = {
  tasks: {
    label: 'Görevler',
    fields: {
      title: 'Başlık *',
      description: 'Açıklama',
      due_at: 'Teslim tarihi (isteğe bağlı)',
    },
  },
  courses: {
    label: 'Dersler',
    fields: {
      name: 'Ders adı *',
      code: 'Ders kodu',
      instructor: 'Öğretim üyesi',
    },
  },
  schedule_items: {
    label: 'Ders Programı',
    fields: {
      start_time: 'Başlangıç saati (örn: 09:00) *',
      end_time: 'Bitiş saati (örn: 10:30) *',
      room: 'Derslik',
    },
  },
} as const;

type Tab = keyof typeof TABS;
const isDateField = (k: string) => k === 'due_at';
const COURSE_COLORS = [
  { name: 'Yeşil', value: '#2F6F5E' },
  { name: 'Mavi', value: '#355AA8' },
  { name: 'Mor', value: '#7C3AED' },
  { name: 'Turuncu', value: '#C56A18' },
  { name: 'Kırmızı', value: '#B42318' },
  { name: 'Gri', value: '#475569' },
] as const;
const SOURCE_LABEL: Record<string, string> = {
  mail: 'Mail',
  note: 'Not',
  campus: 'Kampüs',
  manual: 'Manuel',
};
export default function Planner() {
  useTheme();
  const plannerLinkStyle = { color: COLORS.plannerAccent, textAlign: 'left' as const };
  const [tab, setTab] = useState<Tab>('tasks');
  const [rows, setRows] = useState<any[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [form, setForm] = useState<Record<string, any>>({});
  const [busy, setBusy] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const check = async <T,>(q: PromiseLike<{ data: T; error: any }>) => {
    const { data, error } = await q;
    if (error) throw error;
    return data;
  };

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const courseList = await check(supabase.from('courses').select('*').order('name'));
      setCourses((courseList ?? []) as Course[]);

      if (tab === 'schedule_items') {
        const list = await check(
          supabase
            .from('schedule_items')
            .select('*')
            .order('day_of_week')
            .order('start_time'),
        );
        setRows(list ?? []);
      } else if (tab === 'tasks') {
        const list = await check(
          supabase
            .from('tasks')
            .select('*')
            .order('is_completed')
            .order('due_at', { ascending: true, nullsFirst: false }),
        );
        setRows(list ?? []);
      } else {
        const list = await check(supabase.from('courses').select('*').order('name'));
        setRows(list ?? []);
      }
    } catch (e) {
      feedback.show('Yüklenemedi', (e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }, [tab]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const switchTab = (next: Tab) => {
    if (next === tab) return;
    setTab(next);
    setForm(
      next === 'schedule_items'
        ? { day_of_week: 1 }
        : next === 'courses'
          ? { color_hex: COURSE_COLORS[0].value }
          : {},
    );
    setRows([]);
  };

  const run = async (job: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await job();
    } catch (e) {
      feedback.show('İşlem tamamlanamadı', (e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    run(async () => {
      const v: Record<string, any> = {};

      if (tab === 'courses') {
        const name = String(form.name ?? '').trim();
        if (!name) throw new Error('Ders adını girin.');
        const color = String(form.color_hex ?? '').trim() || '#2F6F5E';
        if (!isValidHexColor(color)) throw new Error('Lütfen listeden bir ders rengi seçin.');
        v.name = name;
        v.code = String(form.code ?? '').trim() || null;
        v.instructor = String(form.instructor ?? '').trim() || null;
        v.color_hex = color;
      } else if (tab === 'schedule_items') {
        if (!form.course_id) throw new Error('Bir ders seçin.');
        const day = Number(form.day_of_week);
        if (!Number.isInteger(day) || day < 1 || day > 7) throw new Error('Gün seçin (Pzt–Paz).');
        const start = String(form.start_time ?? '').trim();
        const end = String(form.end_time ?? '').trim();
        if (!isValidTime(start) || !isValidTime(end)) {
          throw new Error('Saatleri SS:DD biçiminde girin (örn: 09:00).');
        }
        if (timeToMinutes(end) <= timeToMinutes(start)) {
          throw new Error('Bitiş saati başlangıç saatinden sonra olmalıdır.');
        }
        v.course_id = form.course_id;
        v.day_of_week = day;
        v.start_time = normalizeTime(start);
        v.end_time = normalizeTime(end);
        v.room = String(form.room ?? '').trim() || null;
      } else if (tab === 'tasks') {
        const title = String(form.title ?? '').trim();
        if (!title) throw new Error('Görev başlığını girin.');
        const dueRaw = String(form.due_at ?? '').trim();
        let dueIso: string | null = null;
        if (dueRaw) {
          const parsed = parseLocalDateTime(dueRaw);
          if (!parsed) throw new Error('Teslim tarihi geçersiz. Örnek: 2026-12-25 14:30');
          dueIso = parsed.toISOString();
        }
        v.title = title;
        v.description = String(form.description ?? '').trim() || null;
        v.due_at = dueIso;
        v.course_id = form.course_id ?? null;
      }

      const saved: any = await check(
        form.id
          ? supabase.from(tab).update(v).eq('id', form.id).select().single()
          : supabase.from(tab).insert(v).select().single(),
      );

      if (tab === 'tasks') {
        await cancel(saved.notification_id);
        const target = saved.is_completed ? null : (saved.due_at ?? saved.starts_at);
        const notifId = await schedule(saved.title, target);
        await check(supabase.from(tab).update({ notification_id: notifId }).eq('id', saved.id));
      }

      setForm(
        tab === 'schedule_items'
          ? { day_of_week: 1 }
          : tab === 'courses'
            ? { color_hex: COURSE_COLORS[0].value }
            : {},
      );
      await load();
    });

  const startEdit = (r: any) => {
    if (tab === 'schedule_items') {
      setForm({
        id: r.id,
        course_id: r.course_id,
        day_of_week: r.day_of_week,
        start_time: normalizeTime(r.start_time ?? ''),
        end_time: normalizeTime(r.end_time ?? ''),
        room: r.room ?? '',
      });
    } else if (tab === 'tasks') {
      setForm({
        id: r.id,
        course_id: r.course_id ?? null,
        title: r.title ?? '',
        description: r.description ?? '',
        due_at: formatLocalDateTime(r.due_at),
      });
    } else {
      setForm({
        id: r.id,
        name: r.name ?? '',
        code: r.code ?? '',
        instructor: r.instructor ?? '',
        color_hex: r.color_hex ?? '#2F6F5E',
      });
    }
  };

  const remove = (r: any) => {
    const label = r.title ?? r.name ?? `${DAY_NAMES[r.day_of_week] ?? ''} ${normalizeTime(r.start_time ?? '')}`;
    const extra = tab === 'courses' ? '\nBu derse bağlı program satırları da silinir.' : '';
    void feedback.confirm('Silinsin mi?', `${label}${extra}`, { confirmLabel: 'Sil', destructive: true }).then((confirmed) => {
      if (!confirmed) return;
      void run(async () => {
        await check(supabase.from(tab).delete().eq('id', r.id));
        await cancel(r.notification_id);
        if (r.attachment_path) {
          await supabase.storage.from('task-attachments').remove([r.attachment_path]);
        }
        setForm(
          tab === 'schedule_items'
            ? { day_of_week: 1 }
            : tab === 'courses'
              ? { color_hex: COURSE_COLORS[0].value }
              : {},
        );
        await load();
      });
    });
  };

  const toggleTask = (r: TaskItem) =>
    run(async () => {
      const done = !r.is_completed;
      await cancel(r.notification_id);
      const id = done ? null : await schedule(r.title, r.due_at);
      await check(
        supabase.from('tasks').update({ is_completed: done, notification_id: id }).eq('id', r.id),
      );
      await load();
    });

  const attachImage = (r: TaskItem, camera: boolean) =>
    run(async () => {
      const [uri] = await pick(camera, false);
      if (!uri) return;
      const path = `${await userId()}/${r.id}_${Date.now()}.jpg`;
      await upload('task-attachments', path, uri);
      await check(supabase.from('tasks').update({ attachment_path: path }).eq('id', r.id));
      if (r.attachment_path) {
        await supabase.storage.from('task-attachments').remove([r.attachment_path]);
      }
      await load();
    });

  const viewAttachment = (r: TaskItem) =>
    run(async () => {
      if (!r.attachment_path) return;
      const { data, error } = await supabase.storage
        .from('task-attachments')
        .createSignedUrl(r.attachment_path, 300);
      if (error || !data?.signedUrl) throw error ?? new Error('Görsel açılamadı.');
      setPreviewUrl(data.signedUrl);
    });

  const removeAttachment = (r: TaskItem) => {
    void feedback.confirm('Görseli kaldır', 'Göreve ekli görsel silinsin mi?', {
      confirmLabel: 'Kaldır',
      destructive: true,
    }).then((confirmed) => {
      if (!confirmed) return;
      void run(async () => {
        if (!r.attachment_path) return;
        await check(supabase.from('tasks').update({ attachment_path: null }).eq('id', r.id));
        await supabase.storage.from('task-attachments').remove([r.attachment_path]);
        await load();
      });
    });
  };

  const courseById = (id: string | null) => courses.find((c) => c.id === id);
  const hasCourse = tab === 'tasks' || tab === 'schedule_items';

  return (
    <TabSwipeView>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
    <ScrollView
      contentContainerStyle={[ui.scroll, { backgroundColor: COLORS.plannerSurface }]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      refreshControl={<RefreshControl refreshing={busy} onRefresh={load} tintColor={COLORS.plannerAccent} />}
    >
      <View style={ui.row}>
        {(Object.keys(TABS) as Tab[]).map((t) => {
          const active = t === tab;
          return (
            <Pressable
              key={t}
              style={[ui.chip, active && { backgroundColor: COLORS.plannerAction, borderColor: COLORS.plannerAccent }]}
              onPress={() => switchTab(t)}
            >
              <Text style={[ui.chipText, active && ui.chipTextActive]}>{TABS[t].label}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={[ui.card, { backgroundColor: COLORS.plannerSurface, borderColor: COLORS.plannerSurface }]}>
        <Text style={[ui.title, { color: COLORS.plannerAccent, fontSize: 21 }]}>Akademik Planım</Text>
        <Text style={ui.subtitle}>Görevlerini, derslerini ve haftalık ders programını tek yerden düzenle.</Text>
      </View>

      <View style={[ui.card, { borderTopWidth: 3, borderTopColor: COLORS.plannerAccent }]}>
        <Text style={ui.sectionTitle}>
          {form.id ? `${TABS[tab].label} düzenle` : `Yeni ${TABS[tab].label.toLocaleLowerCase('tr-TR')} kaydı`}
        </Text>

        {tab === 'schedule_items' && (
          <View style={{ gap: 6 }}>
            <Text style={ui.subtitle}>Gün *</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {[1, 2, 3, 4, 5, 6, 7].map((d) => {
                const active = Number(form.day_of_week) === d;
                return (
                  <Pressable
                    key={d}
                    style={[
                      ui.chip,
                      active && { backgroundColor: COLORS.plannerAction, borderColor: COLORS.plannerAccent },
                    ]}
                    onPress={() => setForm({ ...form, day_of_week: d })}
                  >
                    <Text style={[ui.chipText, active && ui.chipTextActive]}>{SHORT_DAY_NAMES[d]}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        )}

        {Object.entries(TABS[tab].fields).map(([k, label]) =>
          isDateField(k) ? (
            <DateTimePickerField
              key={k}
              value={String(form[k] ?? '')}
              onChange={(value) => setForm({ ...form, [k]: value })}
              placeholder={label}
              accentColor={COLORS.plannerAction}
              allowClear
            />
          ) : (
            <TextInput
              key={k}
              style={ui.input}
              placeholder={label}
              placeholderTextColor={COLORS.muted}
              value={String(form[k] ?? '')}
              autoCapitalize={k === 'color_hex' ? 'none' : 'sentences'}
              onChangeText={(s) => setForm({ ...form, [k]: s })}
            />
          ),
        )}

        {tab === 'courses' && (
          <View style={{ gap: 8 }}>
            <Text style={ui.subtitle}>Ders rengi</Text>
            <View style={[ui.row, { flexWrap: 'wrap' }]}>
              {COURSE_COLORS.map((color) => {
                const selected = (form.color_hex ?? COURSE_COLORS[0].value) === color.value;
                return (
                  <Pressable
                    key={color.value}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    onPress={() => setForm({ ...form, color_hex: color.value })}
                    style={[
                      ui.chip,
                      { paddingVertical: 8, borderColor: selected ? color.value : COLORS.borderStrong },
                      selected && { backgroundColor: color.value, borderColor: color.value },
                    ]}
                  >
                    <View style={ui.row}>
                      <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: color.value, borderWidth: selected ? 1 : 0, borderColor: '#fff' }} />
                      <Text style={[ui.chipText, selected && ui.chipTextActive]}>{color.name}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}

        {hasCourse && (
          <View style={{ gap: 6 }}>
            <Text style={ui.subtitle}>
              {tab === 'schedule_items' ? 'Ders *' : 'Ders (isteğe bağlı)'}
            </Text>
            {courses.length ? (
              <View style={ui.row}>
                {courses.map((c) => {
                  const selected = form.course_id === c.id;
                  return (
                    <Pressable
                      key={c.id}
                      style={[ui.chip, selected && { backgroundColor: c.color_hex ?? COLORS.plannerAction, borderColor: c.color_hex ?? COLORS.plannerAccent }]}
                      onPress={() =>
                        setForm({
                          ...form,
                          course_id: tab === 'tasks' && selected ? null : c.id,
                        })
                      }
                    >
                      <Text style={[ui.chipText, selected && ui.chipTextActive]}>{c.name}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <Text style={ui.subtitle}>Önce Dersler sekmesinden ders ekleyin.</Text>
            )}
          </View>
        )}

        <View style={ui.row}>
          <Pressable
            style={[
              ui.button,
              { flex: 1, backgroundColor: COLORS.plannerAction },
              busy && ui.buttonDisabled,
            ]}
            disabled={busy}
            onPress={save}
          >
            <Text style={ui.buttonText}>{form.id ? 'Güncelle' : 'Ekle'}</Text>
          </Pressable>
          {form.id && (
            <Pressable
              style={[
                ui.outlineButton,
                { paddingHorizontal: 16, borderColor: COLORS.plannerAccent },
              ]}
                onPress={() =>
                  setForm(
                    tab === 'schedule_items'
                      ? { day_of_week: 1 }
                      : tab === 'courses'
                        ? { color_hex: COURSE_COLORS[0].value }
                        : {},
                  )
                }
            >
              <Text style={[ui.outlineButtonText, { color: COLORS.plannerAccent }]}>Vazgeç</Text>
            </Pressable>
          )}
        </View>
      </View>

      {!rows.length && (
        <View style={ui.card}>
          <Text style={ui.subtitle}>Bu sekmede henüz kayıt yok.</Text>
        </View>
      )}

      {tab === 'tasks' &&
        (rows as TaskItem[]).map((r) => {
          const course = courseById(r.course_id);
          return (
            <View
              key={r.id}
              style={[
                ui.card,
                { borderLeftWidth: 3, borderLeftColor: COLORS.plannerAccent },
                r.is_completed && { opacity: 0.65 },
              ]}
            >
              <View style={ui.between}>
                <Text
                  style={{
                    fontWeight: '700',
                    color: COLORS.text,
                    flex: 1,
                    textDecorationLine: r.is_completed ? 'line-through' : 'none',
                  }}
                >
                  {r.is_completed ? '✓ ' : ''}
                  {r.title}
                </Text>
                {r.source && r.source !== 'manual' && (
                  <View style={ui.badge}>
                    <Text style={ui.badgeText}>{SOURCE_LABEL[r.source] ?? r.source}</Text>
                  </View>
                )}
              </View>
              {course && (
                <Text style={[ui.subtitle, { color: course.color_hex ?? COLORS.primary, fontWeight: '600' }]}>
                  ● {course.name}
                </Text>
              )}
              {!!r.description && <Text style={{ color: COLORS.text }}>{r.description}</Text>}
              {!!r.due_at && (
                <Text style={ui.subtitle}>Teslim: {formatTurkishDateTime(r.due_at)}</Text>
              )}
              {!!r.attachment_path && (
                <View style={ui.row}>
                  <Pressable onPress={() => viewAttachment(r)}>
                    <Text style={[ui.link, plannerLinkStyle]}>Görseli aç</Text>
                  </Pressable>
                  <Pressable onPress={() => removeAttachment(r)}>
                    <Text style={[ui.link, { color: COLORS.danger }]}>Görseli sil</Text>
                  </Pressable>
                </View>
              )}
              <View style={ui.row}>
                <Pressable disabled={busy} onPress={() => toggleTask(r)}>
                  <Text style={[ui.link, plannerLinkStyle]}>{r.is_completed ? 'Geri al' : 'Tamamla'}</Text>
                </Pressable>
                <Pressable disabled={busy} onPress={() => attachImage(r, true)}>
                  <Text style={[ui.link, plannerLinkStyle]}>Kamera</Text>
                </Pressable>
                <Pressable disabled={busy} onPress={() => attachImage(r, false)}>
                  <Text style={[ui.link, plannerLinkStyle]}>Galeri</Text>
                </Pressable>
                <Pressable disabled={busy} onPress={() => startEdit(r)}>
                  <Text style={[ui.link, plannerLinkStyle]}>Düzenle</Text>
                </Pressable>
                <Pressable disabled={busy} onPress={() => remove(r)}>
                  <Text style={[ui.link, { color: COLORS.danger }]}>Sil</Text>
                </Pressable>
              </View>
            </View>
          );
        })}

      {tab === 'schedule_items' &&
        (rows as ScheduleItem[]).map((r) => {
          const course = courseById(r.course_id);
          return (
            <View
              key={r.id}
              style={[ui.card, { borderLeftWidth: 4, borderLeftColor: course?.color_hex ?? COLORS.primary }]}
            >
              <Text style={{ fontWeight: '700', color: COLORS.text }}>
                {DAY_NAMES[r.day_of_week] ?? `${r.day_of_week}. gün`}  •  {normalizeTime(r.start_time)} – {normalizeTime(r.end_time)}
              </Text>
              <Text style={{ color: COLORS.text, fontWeight: '500' }}>{course?.name ?? 'Ders'}</Text>
              {!!r.room && <Text style={ui.subtitle}>Derslik: {r.room}</Text>}
              <View style={ui.row}>
                <Pressable disabled={busy} onPress={() => startEdit(r)}>
                  <Text style={[ui.link, plannerLinkStyle]}>Düzenle</Text>
                </Pressable>
                <Pressable disabled={busy} onPress={() => remove(r)}>
                  <Text style={[ui.link, { color: COLORS.danger }]}>Sil</Text>
                </Pressable>
              </View>
            </View>
          );
        })}

      {tab === 'courses' &&
        (rows as Course[]).map((r) => (
          <View
            key={r.id}
            style={[ui.card, { borderLeftWidth: 4, borderLeftColor: r.color_hex ?? COLORS.primary }]}
          >
            <Text style={{ fontWeight: '700', color: COLORS.text }}>
              {r.name}
              {r.code ? ` (${r.code})` : ''}
            </Text>
            {!!r.instructor && <Text style={ui.subtitle}>{r.instructor}</Text>}
            <View style={ui.row}>
              <Pressable disabled={busy} onPress={() => startEdit(r)}>
                <Text style={[ui.link, plannerLinkStyle]}>Düzenle</Text>
              </Pressable>
              <Pressable disabled={busy} onPress={() => remove(r)}>
                <Text style={[ui.link, { color: COLORS.danger }]}>Sil</Text>
              </Pressable>
            </View>
          </View>
        ))}

      <Modal visible={Boolean(previewUrl)} transparent animationType="fade" onRequestClose={() => setPreviewUrl(null)}>
        <View
          style={{
            flex: 1,
            backgroundColor: 'rgba(0,0,0,0.85)',
            justifyContent: 'center',
            alignItems: 'center',
            padding: 20,
            gap: 16,
          }}
        >
          {previewUrl && (
            <Image
              source={{ uri: previewUrl }}
              style={{ width: '100%', height: '75%', borderRadius: 12 }}
              resizeMode="contain"
            />
          )}
          <Pressable
            style={[ui.button, { paddingHorizontal: 32, backgroundColor: COLORS.plannerAction }]}
            onPress={() => setPreviewUrl(null)}
          >
            <Text style={ui.buttonText}>Kapat</Text>
          </Pressable>
        </View>
      </Modal>
    </ScrollView>
    </KeyboardAvoidingView>
    </TabSwipeView>
  );
}
