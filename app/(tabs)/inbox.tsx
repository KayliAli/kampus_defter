import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Linking, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { formatTurkishDateTime, parseLocalDateTime } from '../../src/lib/date';
import { supabase } from '../../src/lib/supabase';
import { COLORS, ui } from '../../src/lib/ui';
import { refreshCampusEvents } from '../../src/services/campus';
import { sync } from '../../src/services/mail';
import { schedule } from '../../src/services/notifications';
import type { CampusEvent, MailCategory, MailItem } from '../../src/types/models';

type InboxTab = MailCategory | 'campus';

const TABS: { key: InboxTab; label: string }[] = [
  { key: 'onemli', label: 'Önemli' },
  { key: 'odev', label: 'Ödev' },
  { key: 'duyuru', label: 'Duyuru' },
  { key: 'reklam', label: 'Reklam' },
  { key: 'campus', label: 'Kampüs' },
];

export default function Inbox() {
  const [tab, setTab] = useState<InboxTab>('onemli');
  const [mails, setMails] = useState<MailItem[]>([]);
  const [campus, setCampus] = useState<CampusEvent[]>([]);
  const [mock, setMock] = useState<MailItem[]>([]);
  const [warning, setWarning] = useState('');
  const [date, setDate] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [m, c] = await Promise.all([
      supabase.from('mail_items').select('*').order('received_at', { ascending: false }),
      supabase.from('campus_events').select('*').order('fetched_at', { ascending: false }).limit(50),
    ]);
    if (m.error) setWarning(m.error.message);
    else setMails((m.data ?? []) as MailItem[]);
    if (c.error) setWarning((prev) => [prev, c.error.message].filter(Boolean).join('\n'));
    else setCampus((c.data ?? []) as CampusEvent[]);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function refresh() {
    setBusy(true);
    try {
      const [r, c] = await Promise.all([sync(), refreshCampusEvents()]);
      setMock(r.mock);
      const msgs = [r.warning, c.ok ? c.message : c.message || 'Kampüs etkinlikleri alınamadı.']
        .filter(Boolean);
      setWarning(msgs.join('\n'));
      await load();
    } catch (e) {
      setWarning((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function add(item: MailItem | CampusEvent, kind: 'tasks' | 'events') {
    if (busy) return;
    setBusy(true);
    try {
      const isCampus = tab === 'campus';
      const mailItem = !isCampus ? (item as MailItem) : null;
      const campusItem = isCampus ? (item as CampusEvent) : null;
      const isMock = Boolean(mailItem?.is_mock);
      const linkCol = kind === 'tasks' ? 'converted_task_id' : 'converted_event_id';

      if (mailItem && !isMock && mailItem[linkCol]) {
        throw new Error(kind === 'tasks' ? 'Bu mail zaten göreve eklendi.' : 'Bu mail zaten takvime eklendi.');
      }

      let targetIso: string | null = null;
      if (date.trim()) {
        const parsed = parseLocalDateTime(date);
        if (!parsed) throw new Error('Tarih biçimi geçersiz. Örnek: 2026-12-25 14:30');
        targetIso = parsed.toISOString();
      } else if (campusItem?.starts_at) {
        targetIso = campusItem.starts_at;
      }

      if (!targetIso && kind === 'events') {
        throw new Error('Takvime eklemek için tarih girin (örn: 2026-12-25 14:30).');
      }

      const title = (mailItem?.subject ?? campusItem?.title ?? 'Başlıksız').trim() || 'Başlıksız';
      const details = isCampus
        ? {
            source: 'campus' as const,
            ...(kind === 'tasks'
              ? { due_at: targetIso, description: campusItem?.description ?? null }
              : { starts_at: targetIso!, location: campusItem?.location ?? null }),
          }
        : {
            source: 'mail' as const,
            ...(kind === 'tasks'
              ? { due_at: targetIso, description: mailItem?.snippet ?? null }
              : { starts_at: targetIso! }),
          };

      const row = await supabase.from(kind).insert({ title, ...details }).select().single();
      if (row.error) throw row.error;

      const notifId = await schedule(title, targetIso);
      if (notifId) {
        await supabase.from(kind).update({ notification_id: notifId }).eq('id', row.data.id);
      }

      if (mailItem && !isMock) {
        const upd = await supabase
          .from('mail_items')
          .update({ [linkCol]: row.data.id, is_read: true })
          .eq('id', mailItem.id);
        if (upd.error) throw upd.error;
      }

      setDate('');
      await load();
      Alert.alert('Eklendi', `${title}\n${kind === 'tasks' ? 'Görevlere eklendi.' : 'Uygulama içi takvime eklendi.'}`);
    } catch (e) {
      Alert.alert('Eklenemedi', (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleRead(mail: MailItem) {
    if (mail.is_mock) return;
    const next = !mail.is_read;
    const { error } = await supabase.from('mail_items').update({ is_read: next }).eq('id', mail.id);
    if (error) {
      Alert.alert('Güncellenemedi', error.message);
      return;
    }
    await load();
  }

  function clearAds() {
    Alert.alert('Reklamları temizle', 'Reklam sekmesindeki tüm kayıtlar silinsin mi?', [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Temizle',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.from('mail_items').delete().eq('category', 'reklam');
          if (error) Alert.alert('Temizlenemedi', error.message);
          setMock((prev) => prev.filter((m) => m.category !== 'reklam'));
          await load();
        },
      },
    ]);
  }

  const realMailsForTab = tab === 'campus' ? [] : mails.filter((m) => m.category === tab);
  const mockForTab = tab === 'campus' ? [] : mock.filter((m) => m.category === tab);
  const countFor = (key: InboxTab) => {
    if (key === 'campus') return campus.length;
    return mails.filter((m) => m.category === key).length + mock.filter((m) => m.category === key).length;
  };

  return (
    <ScrollView
      contentContainerStyle={ui.scroll}
      refreshControl={<RefreshControl refreshing={busy} onRefresh={refresh} tintColor={COLORS.primary} />}
    >
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {TABS.map(({ key, label }) => {
          const active = key === tab;
          const count = countFor(key);
          return (
            <Pressable
              key={key}
              style={[ui.chip, active && ui.chipActive]}
              onPress={() => setTab(key)}
            >
              <Text style={[ui.chipText, active && ui.chipTextActive]}>
                {label}
                {count > 0 ? ` (${count})` : ''}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {!!warning && (
        <View style={ui.warningBanner}>
          <Text accessibilityRole="alert" style={ui.warningText}>{warning}</Text>
        </View>
      )}

      {tab !== 'reklam' && (
        <TextInput
          style={ui.input}
          placeholder="Eklenecek tarih (YYYY-AA-GG SS:DD, örn: 2026-12-25 14:30)"
          placeholderTextColor={COLORS.muted}
          value={date}
          onChangeText={setDate}
        />
      )}

      {tab === 'reklam' && (
        <Pressable style={ui.dangerButton} onPress={clearAds}>
          <Text style={ui.dangerButtonText}>Reklamları toplu temizle</Text>
        </Pressable>
      )}

      {tab === 'campus' ? (
        campus.length ? (
          campus.map((ev) => (
            <View key={ev.id} style={ui.card}>
              <Text style={{ fontWeight: '700', color: COLORS.text }}>{ev.title}</Text>
              {!!ev.starts_at && (
                <Text style={ui.subtitle}>{formatTurkishDateTime(ev.starts_at)}</Text>
              )}
              {!!ev.description && (
                <Text style={{ color: COLORS.text }} numberOfLines={4}>{ev.description}</Text>
              )}
              <View style={ui.row}>
                <Pressable disabled={busy} onPress={() => add(ev, 'events')}>
                  <Text style={ui.link}>Takvime ekle</Text>
                </Pressable>
                <Pressable disabled={busy} onPress={() => add(ev, 'tasks')}>
                  <Text style={ui.link}>Göreve ekle</Text>
                </Pressable>
                {!!ev.external_url && (
                  <Pressable onPress={() => Linking.openURL(ev.external_url)}>
                    <Text style={ui.link}>Duyuruyu aç</Text>
                  </Pressable>
                )}
              </View>
            </View>
          ))
        ) : (
          <View style={ui.card}>
            <Text style={ui.subtitle}>Kayıtlı kampüs etkinliği yok. Yenilemek için aşağı çekin.</Text>
          </View>
        )
      ) : realMailsForTab.length || mockForTab.length ? (
        [...realMailsForTab, ...mockForTab].map((m) => (
          <View
            key={m.id}
            style={[
              ui.card,
              tab === 'onemli' && { borderLeftWidth: 4, borderLeftColor: COLORS.warningBorder },
              m.is_read && { opacity: 0.72 },
            ]}
          >
            <View style={ui.between}>
              <Text style={{ fontWeight: m.is_read ? '500' : '700', color: COLORS.text, flex: 1 }}>
                {m.subject ?? '(Konusuz)'}
              </Text>
              {m.is_mock && (
                <View style={[ui.badge, { backgroundColor: COLORS.warningBg }]}>
                  <Text style={[ui.badgeText, { color: COLORS.warningText }]}>Örnek</Text>
                </View>
              )}
              {tab === 'onemli' && !m.is_mock && (
                <View style={[ui.badge, { backgroundColor: COLORS.warningBg }]}>
                  <Text style={[ui.badgeText, { color: COLORS.warningText }]}>Sabit</Text>
                </View>
              )}
            </View>
            {!!m.sender && <Text style={ui.subtitle}>{m.sender}</Text>}
            {!!m.received_at && (
              <Text style={ui.subtitle}>{formatTurkishDateTime(m.received_at)}</Text>
            )}
            {!!m.snippet && (
              <Text style={{ color: COLORS.text }} numberOfLines={4}>{m.snippet}</Text>
            )}
            {(m.converted_task_id || m.converted_event_id) && (
              <View style={ui.row}>
                {!!m.converted_task_id && (
                  <View style={[ui.badge, { backgroundColor: COLORS.successBg }]}>
                    <Text style={[ui.badgeText, { color: COLORS.success }]}>✓ Göreve eklendi</Text>
                  </View>
                )}
                {!!m.converted_event_id && (
                  <View style={[ui.badge, { backgroundColor: COLORS.successBg }]}>
                    <Text style={[ui.badgeText, { color: COLORS.success }]}>✓ Takvime eklendi</Text>
                  </View>
                )}
              </View>
            )}
            {tab !== 'reklam' && (
              <View style={ui.row}>
                {!(m.converted_task_id && !m.is_mock) && (
                  <Pressable disabled={busy} onPress={() => add(m, 'tasks')}>
                    <Text style={ui.link}>Göreve ekle</Text>
                  </Pressable>
                )}
                {!(m.converted_event_id && !m.is_mock) && (
                  <Pressable disabled={busy} onPress={() => add(m, 'events')}>
                    <Text style={ui.link}>Takvime ekle</Text>
                  </Pressable>
                )}
                {!m.is_mock && (
                  <Pressable disabled={busy} onPress={() => toggleRead(m)}>
                    <Text style={ui.link}>{m.is_read ? 'Okunmadı yap' : 'Okundu işaretle'}</Text>
                  </Pressable>
                )}
              </View>
            )}
          </View>
        ))
      ) : (
        <View style={ui.card}>
          <Text style={ui.subtitle}>Bu sekmede kayıt yok. Mail taramak için aşağı çekin.</Text>
        </View>
      )}
    </ScrollView>
  );
}
