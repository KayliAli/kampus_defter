import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  DAY_NAMES,
  formatTurkishDateTime,
  getCurrentDayOfWeek,
  isCurrentLesson,
  normalizeTime,
} from '../../src/lib/date';
import { supabase } from '../../src/lib/supabase';
import { COLORS, ui } from '../../src/lib/ui';
import { sync } from '../../src/services/mail';
import type { CalendarEvent, MailItem, NoteArchive, ScheduleItem, TaskItem } from '../../src/types/models';

const SOURCE_LABEL: Record<string, string> = {
  mail: 'Mail',
  note: 'Not',
  campus: 'Kampüs',
  manual: 'Manuel',
};

type MailSummary = {
  onemli: number;
  odev: number;
  duyuru: number;
  latest: MailItem | null;
};

export default function Home() {
  const [lessons, setLessons] = useState<ScheduleItem[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [mailSummary, setMailSummary] = useState<MailSummary>({
    onemli: 0,
    odev: 0,
    duyuru: 0,
    latest: null,
  });
  const [latestNote, setLatestNote] = useState<NoteArchive | null>(null);
  const [error, setError] = useState('');
  const [warning, setWarning] = useState('');
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const day = getCurrentDayOfWeek();
      const nowIso = new Date().toISOString();
      const [s, t, ev, m, n] = await Promise.all([
        supabase
          .from('schedule_items')
          .select('id,course_id,day_of_week,start_time,end_time,room,courses(name,color_hex)')
          .eq('day_of_week', day)
          .order('start_time'),
        supabase
          .from('tasks')
          .select('*')
          .eq('is_completed', false)
          .order('due_at', { ascending: true, nullsFirst: false })
          .limit(5),
        supabase
          .from('events')
          .select('*')
          .gte('starts_at', nowIso)
          .order('starts_at', { ascending: true })
          .limit(5),
        supabase
          .from('mail_items')
          .select('id,subject,sender,snippet,received_at,category,is_read')
          .neq('category', 'reklam')
          .order('received_at', { ascending: false })
          .limit(30),
        supabase
          .from('note_archives')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(5),
      ]);

      if (s.error || t.error || ev.error || m.error || n.error) {
        throw s.error ?? t.error ?? ev.error ?? m.error ?? n.error;
      }

      setLessons((s.data ?? []) as unknown as ScheduleItem[]);
      setTasks((t.data ?? []) as TaskItem[]);
      setEvents((ev.data ?? []) as CalendarEvent[]);

      const mailRows = (m.data ?? []) as MailItem[];
      const unread = mailRows.filter((item) => !item.is_read);
      setMailSummary({
        onemli: unread.filter((item) => item.category === 'onemli').length,
        odev: unread.filter((item) => item.category === 'odev').length,
        duyuru: unread.filter((item) => item.category === 'duyuru').length,
        latest:
          mailRows.find((item) => item.category === 'onemli') ??
          mailRows[0] ??
          null,
      });

      const notes = (n.data ?? []) as NoteArchive[];
      setLatestNote(notes.find((x) => Boolean(x.pdf_path)) ?? notes[0] ?? null);
    } catch {
      setError('Veriler alınamadı. Yenilemek için aşağı çekin.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const onRefresh = async () => {
    setLoading(true);
    try {
      const r = await sync();
      setWarning(r.warning);
      await load();
    } finally {
      setLoading(false);
    }
  };

  const confirmSignOut = () => {
    Alert.alert('Çıkış yapılsın mı?', 'Çıkış yapıldığında cihazdaki mail jetonu ve planlı bildirimler temizlenir.', [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Çıkış yap', style: 'destructive', onPress: () => supabase.auth.signOut() },
    ]);
  };

  const todayName = DAY_NAMES[getCurrentDayOfWeek()];

  return (
    <ScrollView
      contentContainerStyle={ui.scroll}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={onRefresh} tintColor={COLORS.primary} />}
    >
      <View style={ui.between}>
        <View style={{ gap: 4 }}>
          <Text style={ui.title}>Ana sayfa</Text>
          <Text style={ui.subtitle}>{todayName} · {formatTurkishDateTime(new Date().toISOString())}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Çıkış yap"
          hitSlop={8}
          onPress={confirmSignOut}
          style={ui.iconButton}
        >
          <Ionicons name="log-out-outline" size={21} color={COLORS.primary} />
        </Pressable>
      </View>

      <View style={ui.homeHero}>
        <Text style={ui.homeHeroEyebrow}>KAMPÜS DEFTER</Text>
        <Text style={ui.homeHeroTitle}>Üniversite hayatın, düzenli.</Text>
        <Text style={ui.homeHeroSubtitle}>
          Derslerini, görevlerini ve kampüs gündemini tek yerden takip et.
        </Text>
      </View>

      {!!error && (
        <View style={ui.warningBanner}>
          <Text accessibilityRole="alert" style={ui.warningText}>{error}</Text>
        </View>
      )}
      {!!warning && (
        <View style={ui.warningBanner}>
          <Text accessibilityRole="alert" style={ui.warningText}>{warning}</Text>
        </View>
      )}

      <View style={ui.row}>
        <Pressable style={[ui.outlineButton, { flex: 1 }]} onPress={() => router.push('/planner')}>
          <Text style={ui.outlineButtonText}>+ Görev / Ders</Text>
        </Pressable>
        <Pressable style={[ui.outlineButton, { flex: 1 }]} onPress={() => router.push('/notes')}>
          <Text style={ui.outlineButtonText}>+ Tahta Notu</Text>
        </Pressable>
      </View>

      <View style={ui.card}>
        <View style={ui.between}>
          <Text style={ui.sectionTitle}>Bugünkü dersler</Text>
          <Pressable onPress={() => router.push('/planner')}>
            <Text style={ui.subtitle}>Program →</Text>
          </Pressable>
        </View>
        {lessons.length ? (
          lessons.map((l) => {
            const active = isCurrentLesson(l.start_time, l.end_time);
            return (
              <View
                key={l.id}
                style={{
                  borderLeftWidth: 4,
                  borderLeftColor: l.courses?.color_hex ?? COLORS.primary,
                  paddingLeft: 10,
                  paddingVertical: 4,
                  gap: 2,
                }}
              >
                <View style={ui.between}>
                  <Text style={{ fontWeight: '600', color: COLORS.text }}>
                    {l.courses?.name ?? 'Ders'}
                  </Text>
                  {active && (
                    <View style={ui.badge}>
                      <Text style={ui.badgeText}>Şimdi / Yaklaşıyor</Text>
                    </View>
                  )}
                </View>
                <Text style={ui.subtitle}>
                  {normalizeTime(l.start_time)} – {normalizeTime(l.end_time)}
                  {l.room ? `  •  ${l.room}` : ''}
                </Text>
              </View>
            );
          })
        ) : (
          <Text style={ui.subtitle}>Bugün için kayıtlı ders yok.</Text>
        )}
      </View>

      <View style={ui.card}>
        <View style={ui.between}>
          <Text style={ui.sectionTitle}>Yaklaşan görevler</Text>
          <Pressable onPress={() => router.push('/planner')}>
            <Text style={ui.subtitle}>Tümü →</Text>
          </Pressable>
        </View>
        {tasks.length ? (
          tasks.map((t) => (
            <View key={t.id} style={{ gap: 2, paddingVertical: 3 }}>
              <View style={ui.between}>
                <Text style={{ fontWeight: '600', color: COLORS.text, flex: 1 }}>{t.title}</Text>
                {t.source && t.source !== 'manual' && (
                  <View style={ui.badge}>
                    <Text style={ui.badgeText}>{SOURCE_LABEL[t.source] ?? t.source}</Text>
                  </View>
                )}
              </View>
              {!!t.due_at && <Text style={ui.subtitle}>{formatTurkishDateTime(t.due_at)}</Text>}
            </View>
          ))
        ) : (
          <Text style={ui.subtitle}>Açık görev yok.</Text>
        )}
      </View>

      <View style={ui.card}>
        <View style={ui.between}>
          <Text style={ui.sectionTitle}>Yaklaşan etkinlikler</Text>
          <Pressable onPress={() => router.push('/planner')}>
            <Text style={ui.subtitle}>Takvim →</Text>
          </Pressable>
        </View>
        {events.length ? (
          events.map((ev) => (
            <View key={ev.id} style={{ gap: 2, paddingVertical: 3 }}>
              <Text style={{ fontWeight: '600', color: COLORS.text }}>{ev.title}</Text>
              <Text style={ui.subtitle}>
                {formatTurkishDateTime(ev.starts_at)}
                {ev.location ? `  •  ${ev.location}` : ''}
              </Text>
            </View>
          ))
        ) : (
          <Text style={ui.subtitle}>Yaklaşan takvim etkinliği yok.</Text>
        )}
      </View>

      <Pressable style={ui.card} onPress={() => router.push('/inbox')}>
        <View style={ui.between}>
          <Text style={ui.sectionTitle}>Mail özeti</Text>
          <Text style={ui.subtitle}>Gelen Kutusu →</Text>
        </View>
        <View style={ui.row}>
          <View style={ui.badge}>
            <Text style={ui.badgeText}>Önemli: {mailSummary.onemli}</Text>
          </View>
          <View style={ui.badge}>
            <Text style={ui.badgeText}>Ödev: {mailSummary.odev}</Text>
          </View>
          <View style={ui.badge}>
            <Text style={ui.badgeText}>Duyuru: {mailSummary.duyuru}</Text>
          </View>
        </View>
        {mailSummary.latest ? (
          <View style={{ gap: 2 }}>
            <Text style={{ fontWeight: '600', color: COLORS.text }} numberOfLines={1}>
              {mailSummary.latest.subject ?? '(Konusuz)'}
            </Text>
            <Text style={ui.subtitle} numberOfLines={2}>
              {mailSummary.latest.sender ?? ''}
              {mailSummary.latest.snippet ? ` — ${mailSummary.latest.snippet}` : ''}
            </Text>
          </View>
        ) : (
          <Text style={ui.subtitle}>Yeni mail yok. Tarama için aşağı çekin.</Text>
        )}
      </Pressable>

      <Pressable style={ui.card} onPress={() => router.push('/notes')}>
        <View style={ui.between}>
          <Text style={ui.sectionTitle}>Son ders notu</Text>
          <Text style={ui.subtitle}>Arşiv →</Text>
        </View>
        {latestNote ? (
          <View style={{ gap: 4 }}>
            <View style={ui.between}>
              <Text style={{ fontWeight: '600', color: COLORS.text, flex: 1 }} numberOfLines={1}>
                {latestNote.title}
              </Text>
              {latestNote.pdf_path && (
                <View style={ui.badge}>
                  <Text style={ui.badgeText}>PDF hazır</Text>
                </View>
              )}
            </View>
            {!!latestNote.clean_markdown && (
              <Text style={ui.subtitle} numberOfLines={2}>
                {latestNote.clean_markdown}
              </Text>
            )}
          </View>
        ) : (
          <Text style={ui.subtitle}>Henüz kaydedilmiş tahta notu yok.</Text>
        )}
      </Pressable>
    </ScrollView>
  );
}
