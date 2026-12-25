import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { DateTimePickerField } from '../../src/components/calendar';
import { formatTurkishDateTime, parseLocalDateTime } from '../../src/lib/date';
import { feedback } from '../../src/lib/feedback';
import { supabase } from '../../src/lib/supabase';
import { useTheme } from '../../src/lib/theme';
import { COLORS, ui } from '../../src/lib/ui';
import { TabSwipeView } from '../../src/components/tab-swipe-view';
import { listMailAccounts, sync } from '../../src/services/mail';
import { cancel, schedule } from '../../src/services/notifications';
import type { MailAccount, MailCategory, MailItem } from '../../src/types/models';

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
  const [accounts, setAccounts] = useState<MailAccount[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [warning, setWarning] = useState('');
  const [date, setDate] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [m, a] = await Promise.all([
        supabase
          .from('mail_items')
          .select('*,mail_accounts(label,email,provider)')
          .order('received_at', { ascending: false }),
        listMailAccounts(),
      ]);
      if (m.error) throw m.error;
      setWarning('');
      setMails((m.data ?? []) as MailItem[]);
      setAccounts(a);
    } catch (error) {
      setWarning((error as Error).message);
    }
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
      await load();
      if (r.warning) setWarning(r.warning);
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
      const linkCol = kind === 'tasks' ? 'converted_task_id' : 'converted_event_id';

      if (mailItem[linkCol]) {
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

      const upd = await supabase
        .from('mail_items')
        .update({ [linkCol]: row.data.id, is_read: true })
        .eq('id', mailItem.id)
        .is(linkCol, null)
        .select('id')
        .maybeSingle();
      if (upd.error || !upd.data) {
        const rollback = await supabase.from(kind).delete().eq('id', row.data.id);
        if (rollback.error) {
          throw new Error(`Mail aktarımı tamamlanamadı; oluşturulan kayıt da kaldırılamadı: ${rollback.error.message}`);
        }
        if (upd.error) throw upd.error;
        throw new Error(kind === 'tasks' ? 'Bu mail zaten göreve eklendi.' : 'Bu mail zaten takvime eklendi.');
      }

      let reminderWarning = '';
      try {
        const notifId = await schedule(title, targetIso);
        if (notifId) {
          const reminderUpdate = await supabase.from(kind).update({ notification_id: notifId }).eq('id', row.data.id);
          if (reminderUpdate.error) {
            await cancel(notifId);
            reminderWarning = ` Kayıt eklendi ancak hatırlatma saklanamadı: ${reminderUpdate.error.message}`;
          }
        }
      } catch (error) {
        reminderWarning = ` Kayıt eklendi ancak hatırlatma kurulamadı: ${(error as Error).message}`;
      }

      setDate('');
      await load();
      feedback.show(
        reminderWarning ? 'Aktarıldı, hatırlatma kurulamadı' : 'Eklendi',
        `${title} · ${kind === 'tasks' ? 'Görevlere eklendi.' : 'Takvime eklendi.'}${reminderWarning}`,
        reminderWarning ? 'warning' : 'success',
      );
    } catch (e) {
      feedback.show('Eklenemedi', (e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function toggleRead(mail: MailItem) {
    const next = !mail.is_read;
    const { error } = await supabase.from('mail_items').update({ is_read: next }).eq('id', mail.id);
    if (error) {
      feedback.show('Güncellenemedi', error.message, 'error');
      return;
    }
    await load();
  }

  async function openInGmail(mail: MailItem) {
    const email = mail.mail_accounts?.email;
    if (mail.mail_accounts?.provider !== 'gmail' || !email || !mail.external_message_id) {
      feedback.show('Gmail bağlantısı yok', 'Bu kayıt için Gmail ileti bağlantısı bulunamadı.', 'warning');
      return;
    }
    const url =
      `https://mail.google.com/mail/u/0/?authuser=${encodeURIComponent(email)}` +
      `#all/${encodeURIComponent(mail.external_message_id)}`;
    try {
      await Linking.openURL(url);
    } catch (error) {
      feedback.show('Gmail açılamadı', (error as Error).message, 'error');
    }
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
      let deletion = supabase.from('mail_items').delete().eq('category', 'reklam');
      if (selectedAccountId) deletion = deletion.eq('account_id', selectedAccountId);
      const { error } = await deletion;
      if (error) throw error;
      await load();
      feedback.show('Temizlendi', 'Reklam kayıtları kaldırıldı.', 'success');
    } catch (e) {
      feedback.show('Temizlenemedi', (e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  const visibleMails = mails.filter((mail) => !selectedAccountId || mail.account_id === selectedAccountId);
  const mailsForTab = visibleMails.filter((m) => m.category === tab);
  const unreadCountFor = (key: InboxTab) => {
    return visibleMails.filter((m) => m.category === key && !m.is_read).length;
  };
  const convertedCountFor = (key: InboxTab) => {
    return visibleMails.filter(
      (m) => m.category === key && (Boolean(m.converted_task_id) || Boolean(m.converted_event_id)),
    ).length;
  };
  const lastSync = accounts
    .filter((account) => !selectedAccountId || account.id === selectedAccountId)
    .map((account) => account.last_mail_sync_at)
    .filter((value): value is string => Boolean(value))
    .sort((a, b) => b.localeCompare(a))[0];

  return (
    <TabSwipeView>
    <ScrollView
      contentContainerStyle={[ui.scroll, { backgroundColor: COLORS.inboxSurface }]}
      refreshControl={<RefreshControl refreshing={busy} onRefresh={refresh} tintColor={COLORS.inboxAccent} />}
    >
      <View style={[ui.card, { borderLeftWidth: 4, borderLeftColor: COLORS.inboxAccent }]}>
        <View style={ui.between}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={ui.sectionTitle}>Gelen kutusu</Text>
            <Text style={ui.subtitle}>Önemli e-postalarınızı tek yerden düzenleyin.</Text>
          </View>
          <Pressable
            disabled={busy}
            onPress={refresh}
            style={[ui.outlineButton, { alignSelf: 'flex-start', minWidth: 82 }]}
          >
            <Text style={ui.outlineButtonText}>{busy ? 'Taranıyor…' : 'Yenile'}</Text>
          </Pressable>
        </View>
        <Text style={ui.subtitle}>
          {busy ? 'Hesaplar sırayla taranıyor…' : `Son kontrol: ${lastSync ? formatTurkishDateTime(lastSync) : 'Henüz yok'}`}
        </Text>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {[{ id: null, label: 'Tümü' }, ...accounts.map((account) => ({ id: account.id, label: account.label }))].map((item) => {
          const active = selectedAccountId === item.id;
          return (
            <Pressable
              key={item.id ?? 'all'}
              style={[ui.chip, active && { backgroundColor: COLORS.inboxAction, borderColor: COLORS.inboxAccent }]}
              onPress={() => setSelectedAccountId(item.id)}
            >
              <Text style={[ui.chipText, active && ui.chipTextActive]}>{item.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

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

      {mailsForTab.length ? (
        mailsForTab.map((m) => (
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
                {!!m.mail_accounts?.label && (
                  <View style={[ui.badge, { backgroundColor: COLORS.primaryLight }]}>
                    <Text style={[ui.badgeText, { color: COLORS.inboxAccent }]}>{m.mail_accounts.label}</Text>
                  </View>
                )}
                <View style={[ui.badge, { backgroundColor: m.is_read ? COLORS.bg : COLORS.primaryLight }]}>
                  <Text style={[ui.badgeText, { color: m.is_read ? COLORS.muted : COLORS.inboxAccent }]}>
                    {m.is_read ? 'Okundu' : 'Okunmadı'}
                  </Text>
                </View>
                {tab === 'onemli' && (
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
                {!m.converted_task_id && (
                  <Pressable disabled={busy} onPress={() => add(m, 'tasks')}>
                    <Text style={[ui.link, { color: COLORS.inboxAccent, textAlign: 'left' }]}>Göreve ekle</Text>
                  </Pressable>
                )}
                {!m.converted_event_id && (
                  <Pressable disabled={busy} onPress={() => add(m, 'events')}>
                    <Text style={[ui.link, { color: COLORS.inboxAccent, textAlign: 'left' }]}>Takvime ekle</Text>
                  </Pressable>
                )}
                <Pressable disabled={busy} onPress={() => toggleRead(m)}>
                  <Text style={[ui.link, { color: COLORS.inboxAccent, textAlign: 'left' }]}>
                    {m.is_read ? 'Uygulamada okunmadı yap' : 'Uygulamada okundu yap'}
                  </Text>
                </Pressable>
              </View>
            )}
            {m.mail_accounts?.provider === 'gmail' && !!m.external_message_id && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Özgün iletiyi Gmail'de aç"
                onPress={() => void openInGmail(m)}
              >
                <Text style={[ui.link, { color: COLORS.inboxAccent, textAlign: 'left' }]}>
                  Gmail’de aç ↗
                </Text>
              </Pressable>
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
