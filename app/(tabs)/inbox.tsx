import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { DateTimePickerField } from '../../src/components/calendar';
import { formatTurkishDateTime, parseLocalDateTime } from '../../src/lib/date';
import { feedback } from '../../src/lib/feedback';
import { supabase } from '../../src/lib/supabase';
import { useTheme } from '../../src/lib/theme';
import { COLORS, ui } from '../../src/lib/ui';
import { TabSwipeView } from '../../src/components/tab-swipe-view';
import { sync } from '../../src/services/mail';
import { schedule } from '../../src/services/notifications';
import type { MailCategory, MailItem } from '../../src/types/models';

type InboxTab = MailCategory;

const TABS: { key: InboxTab; label: string }[] = [
  { key: 'odev', label: 'Ödev' },
  { key: 'duyuru', label: 'Duyuru' },
  { key: 'onemli', label: 'Önemli' },
  { key: 'reklam', label: 'Reklam' },
];

export default function Inbox() {
  useTheme();
  const [tab, setTab] = useState<InboxTab>('onemli');
  const [mails, setMails] = useState<MailItem[]>([]);
  const [mock, setMock] = useState<MailItem[]>([]);
  const [warning, setWarning] = useState('');
  const [date, setDate] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const m = await supabase.from('mail_items').select('*').order('received_at', { ascending: false });
    setWarning(m.error?.message ?? '');
    if (!m.error) setMails((m.data ?? []) as MailItem[]);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function refresh() {
    setBusy(true);
    try {
      const r = await sync();
      setMock(r.mock);
      setWarning(r.warning);
      await load();
    } catch (e) {
      setWarning((e as Error).message);
      feedback.show('Yenileme başarısız', (e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function add(item: MailItem, kind: 'tasks' | 'events') {
    if (busy) return;
    setBusy(true);
    try {
      const mailItem = item;
      const isMock = Boolean(mailItem.is_mock);
      const linkCol = kind === 'tasks' ? 'converted_task_id' : 'converted_event_id';

      if (!isMock && mailItem[linkCol]) {
        throw new Error(kind === 'tasks' ? 'Bu mail zaten göreve eklendi.' : 'Bu mail zaten takvime eklendi.');
      }

      let targetIso: string | null = null;
      if (date.trim()) {
        const parsed = parseLocalDateTime(date);
        if (!parsed) throw new Error('Seçilen tarih geçersiz. Tarih seçiciyi yeniden deneyin.');
        targetIso = parsed.toISOString();
      } else if (kind === 'events' && mailItem.received_at) {
        targetIso = mailItem.received_at;
      }

      if (!targetIso && kind === 'events') {
        throw new Error('Takvime eklemek için bir tarih seçin.');
      }

      const title = mailItem.subject?.trim() || 'Başlıksız';
      const details = {
        source: 'mail' as const,
        ...(kind === 'tasks'
          ? { due_at: targetIso, description: mailItem.snippet ?? null }
          : { starts_at: targetIso! }),
      };

      const row = await supabase.from(kind).insert({ title, ...details }).select().single();
      if (row.error) throw row.error;

      const notifId = await schedule(title, targetIso);
      if (notifId) {
        await supabase.from(kind).update({ notification_id: notifId }).eq('id', row.data.id);
      }

      if (!isMock) {
        const upd = await supabase
          .from('mail_items')
          .update({ [linkCol]: row.data.id, is_read: true })
          .eq('id', mailItem.id);
        if (upd.error) throw upd.error;
      }

      setDate('');
      await load();
      feedback.show(
        'Eklendi',
        `${title} · ${kind === 'tasks' ? 'Görevlere eklendi.' : 'Takvime eklendi.'}`,
        'success',
      );
    } catch (e) {
      feedback.show('Eklenemedi', (e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function toggleRead(mail: MailItem) {
    if (mail.is_mock) return;
    const next = !mail.is_read;
    const { error } = await supabase.from('mail_items').update({ is_read: next }).eq('id', mail.id);
    if (error) {
      feedback.show('Güncellenemedi', error.message, 'error');
      return;
    }
    await load();
  }

  async function clearAds() {
    const confirmed = await feedback.confirm(
      'Reklamları temizle',
      'Reklam sekmesindeki tüm kayıtlar silinsin mi?',
      { confirmLabel: 'Temizle', destructive: true },
    );
    if (!confirmed) return;
    setBusy(true);
    try {
      const { error } = await supabase.from('mail_items').delete().eq('category', 'reklam');
      if (error) throw error;
      setMock((prev) => prev.filter((m) => m.category !== 'reklam'));
      await load();
      feedback.show('Temizlendi', 'Reklam kayıtları kaldırıldı.', 'success');
    } catch (e) {
      feedback.show('Temizlenemedi', (e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  const realMailsForTab = mails.filter((m) => m.category === tab);
  const mockForTab = mock.filter((m) => m.category === tab);
  const unreadCountFor = (key: InboxTab) => {
    return [...mails, ...mock].filter((m) => m.category === key && !m.is_read).length;
  };
  const convertedCountFor = (key: InboxTab) => {
    return [...mails, ...mock].filter(
      (m) => m.category === key && (Boolean(m.converted_task_id) || Boolean(m.converted_event_id)),
    ).length;
  };

  return (
    <TabSwipeView>
    <ScrollView
      contentContainerStyle={[ui.scroll, { backgroundColor: COLORS.inboxSurface }]}
      refreshControl={<RefreshControl refreshing={busy} onRefresh={refresh} tintColor={COLORS.inboxAccent} />}
    >
      <View style={[ui.card, { borderLeftWidth: 4, borderLeftColor: COLORS.inboxAccent }]}>
        <Text style={ui.sectionTitle}>Gelen kutusu</Text>
        <Text style={ui.subtitle}>Önemli e-postalarınızı tek yerden düzenleyin.</Text>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {TABS.map(({ key, label }) => {
          const active = key === tab;
          const unread = unreadCountFor(key);
          const converted = convertedCountFor(key);
          return (
            <Pressable
              key={key}
              style={[ui.chip, active && { backgroundColor: COLORS.inboxAction, borderColor: COLORS.inboxAccent }]}
              onPress={() => setTab(key)}
            >
              <View style={ui.row}>
                <Text style={[ui.chipText, active && ui.chipTextActive]}>{label}</Text>
                {unread > 0 && (
                  <View style={[ui.badge, { backgroundColor: active ? COLORS.inboxAccent : COLORS.primaryLight, paddingHorizontal: 6 }]}>
                    <Text style={[ui.badgeText, active && { color: '#fff' }]}>{unread}</Text>
                  </View>
                )}
                {converted > 0 && <Text style={{ color: active ? '#D1FAE5' : COLORS.success, fontSize: 11, fontWeight: '700' }}>✓{converted}</Text>}
              </View>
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
        <View style={{ gap: 6 }}>
          <Text style={ui.subtitle}>Aktarım tarihi · boş bırakılırsa otomatik belirlenir</Text>
          <DateTimePickerField
            value={date}
            onChange={setDate}
            placeholder="Tarih ve saat seç"
            accentColor={COLORS.inboxAction}
            allowClear
          />
        </View>
      )}

      {tab === 'reklam' && (
        <Pressable style={ui.dangerButton} onPress={clearAds}>
          <Text style={ui.dangerButtonText}>Reklamları toplu temizle</Text>
        </Pressable>
      )}

      {realMailsForTab.length || mockForTab.length ? (
        [...realMailsForTab, ...mockForTab].map((m) => (
          <View
            key={m.id}
            style={[
              ui.card,
              { borderLeftWidth: 3, borderLeftColor: COLORS.inboxAccent },
              tab === 'onemli' && { borderLeftWidth: 4, borderLeftColor: COLORS.warningBorder },
              m.is_read && { opacity: 0.72 },
            ]}
          >
            <View style={ui.between}>
              <Text style={{ fontWeight: m.is_read ? '500' : '700', color: COLORS.text, flex: 1 }}>
                {m.subject ?? '(Konusuz)'}
              </Text>
              <View style={[ui.row, { flexWrap: 'nowrap' }]}>
                {!m.is_mock && (
                  <View style={[ui.badge, { backgroundColor: m.is_read ? COLORS.bg : COLORS.primaryLight }]}>
                    <Text style={[ui.badgeText, { color: m.is_read ? COLORS.muted : COLORS.inboxAccent }]}>
                      {m.is_read ? 'Okundu' : 'Okunmadı'}
                    </Text>
                  </View>
                )}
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
                    <Text style={[ui.link, { color: COLORS.inboxAccent, textAlign: 'left' }]}>Göreve ekle</Text>
                  </Pressable>
                )}
                {!(m.converted_event_id && !m.is_mock) && (
                  <Pressable disabled={busy} onPress={() => add(m, 'events')}>
                    <Text style={[ui.link, { color: COLORS.inboxAccent, textAlign: 'left' }]}>Takvime ekle</Text>
                  </Pressable>
                )}
                {!m.is_mock && (
                  <Pressable disabled={busy} onPress={() => toggleRead(m)}>
                    <Text style={[ui.link, { color: COLORS.inboxAccent, textAlign: 'left' }]}>
                      {m.is_read ? 'Okunmadı yap' : 'Okundu işaretle'}
                    </Text>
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
    </TabSwipeView>
  );
}
