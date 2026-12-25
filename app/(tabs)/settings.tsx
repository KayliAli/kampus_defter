import * as Picker from 'expo-image-picker';
import * as N from 'expo-notifications';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { formatTurkishDateTime } from '../../src/lib/date';
import { feedback } from '../../src/lib/feedback';
import { userId } from '../../src/lib/image';
import { supabase } from '../../src/lib/supabase';
import { useTheme } from '../../src/lib/theme';
import { COLORS, ui } from '../../src/lib/ui';
import { TabSwipeView } from '../../src/components/tab-swipe-view';
import {
  connectGmailAccount,
  forget,
  getMailTokenStatus,
  listMailAccounts,
} from '../../src/services/mail';
import { cancelAll, schedule } from '../../src/services/notifications';
import type { MailAccount, MailConnectionStatus, Profile } from '../../src/types/models';

type PermStatus = 'granted' | 'denied' | 'undetermined';

const permLabel = (status: PermStatus) =>
  status === 'granted' ? 'İzin açık' : status === 'denied' ? 'Reddedildi' : 'Sorulmadı';

const permBadgeStyle = (status: PermStatus) =>
  status === 'granted'
    ? { backgroundColor: COLORS.successBg, color: COLORS.success }
    : status === 'denied'
      ? { backgroundColor: COLORS.dangerBg, color: COLORS.danger }
      : { backgroundColor: COLORS.primaryLight, color: COLORS.primaryDark };

export default function Settings() {
  const { mode, setMode, storageError } = useTheme();
  const [profile, setProfile] = useState<Partial<Profile>>({});
  const [email, setEmail] = useState('');
  const [mailAccounts, setMailAccounts] = useState<MailAccount[]>([]);
  const [tokenStatuses, setTokenStatuses] = useState<Record<string, MailConnectionStatus>>({});
  const [newMailLabel, setNewMailLabel] = useState('');
  const [notifPerm, setNotifPerm] = useState<PermStatus>('undetermined');
  const [camPerm, setCamPerm] = useState<PermStatus>('undetermined');
  const [libPerm, setLibPerm] = useState<PermStatus>('undetermined');
  const [busy, setBusy] = useState(false);
  const [themeBusy, setThemeBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [{ data: sessionData }, profRes, accounts, nPerm, cPerm, lPerm] = await Promise.all([
        supabase.auth.getSession(),
        supabase.from('profiles').select('*').single(),
        listMailAccounts(),
        N.getPermissionsAsync(),
        Picker.getCameraPermissionsAsync(),
        Picker.getMediaLibraryPermissionsAsync(),
      ]);
      if (profRes.error) throw profRes.error;
      const statuses = await Promise.all(
        accounts
          .filter((account) => account.provider === 'gmail')
          .map(async (account) => [account.id, await getMailTokenStatus(account.id)] as const),
      );
      setEmail(sessionData.session?.user?.email ?? '');
      if (profRes.data) setProfile(profRes.data as Profile);
      setMailAccounts(accounts);
      setTokenStatuses(Object.fromEntries(statuses));
      setNotifPerm((nPerm.status as PermStatus) ?? 'undetermined');
      setCamPerm((cPerm.status as PermStatus) ?? 'undetermined');
      setLibPerm((lPerm.status as PermStatus) ?? 'undetermined');
    } catch (e) {
      feedback.show('Ayarlar yüklenemedi', (e as Error).message, 'error');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') load();
    });
    return () => sub.remove();
  }, [load]);

  const run = async (job: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await job();
      await load();
    } catch (e) {
      feedback.show('İşlem tamamlanamadı', (e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const saveProfile = async (values: Partial<Profile>) => {
    const uid = await userId();
    const { error } = await supabase.from('profiles').update(values).eq('id', uid);
    if (error) throw error;
  };

  const changeTheme = async (nextMode: 'light' | 'dark') => {
    setThemeBusy(true);
    try {
      await setMode(nextMode);
      feedback.show(
        'Tema güncellendi',
        nextMode === 'dark' ? 'Koyu tema etkinleştirildi.' : 'Açık tema etkinleştirildi.',
        'success',
      );
    } catch (error) {
      feedback.show('Tema kaydedilemedi', (error as Error).message, 'error');
    } finally {
      setThemeBusy(false);
    }
  };

  const openSettingsPrompt = async (label: string) => {
    const confirmed = await feedback.confirm(
      `${label} izni kapalı`,
      'İzni açmak veya değiştirmek için cihaz ayarlarını açın.',
      { confirmLabel: 'Ayarları aç' },
    );
    if (confirmed) await Linking.openSettings();
  };

  const addMailAccount = () =>
    run(async () => {
      const account = await connectGmailAccount(newMailLabel);
      if (!account) {
        feedback.show('İptal edildi', 'Gmail hesabı bağlanmadı.', 'warning');
        return;
      }
      setNewMailLabel('');
      feedback.show('Gmail bağlandı', `${account.email} salt okunur erişimle eklendi.`, 'success');
    });

  const reconnectMailAccount = (account: MailAccount) =>
    run(async () => {
      if (account.provider === 'mock') {
        const { error } = await supabase
          .from('mail_accounts')
          .update({ status: 'active', sync_enabled: true })
          .eq('id', account.id);
        if (error) throw error;
      } else if (account.provider === 'gmail') {
        const connected = await connectGmailAccount(account.label, account);
        if (!connected) {
          feedback.show('İptal edildi', 'Gmail hesabı yeniden bağlanmadı.', 'warning');
        }
      } else {
        feedback.show('Desteklenmiyor', 'Bu sürümde yalnızca Gmail hesapları kullanılabilir.', 'warning');
      }
    });

  const disconnectMailAccount = async (account: MailAccount) => {
    const confirmed = await feedback.confirm(
      'Hesap bağlantısını kes',
      `${account.label} hesabının cihazdaki jetonu silinecek ve eşitleme kapatılacak.`,
      { confirmLabel: 'Bağlantıyı kes', destructive: true },
    );
    if (!confirmed) return;
    await run(async () => {
      await forget(account.id);
      const { error } = await supabase
        .from('mail_accounts')
        .update({ sync_enabled: false, status: 'needs_reauth' })
        .eq('id', account.id);
      if (error) throw error;
      const clearSummaries = await feedback.confirm(
        'Mail özetlerini temizle?',
        'Bu hesaptan alınmış eski mail özetleri de silinsin mi?',
        { confirmLabel: 'Özetleri sil', destructive: true },
      );
      if (clearSummaries) {
        const { error: deleteError } = await supabase.from('mail_items').delete().eq('account_id', account.id);
        if (deleteError) throw deleteError;
      }
    });
  };

  const toggleMailAccountSync = (account: MailAccount, value: boolean) =>
    run(async () => {
      const tokenStatus = tokenStatuses[account.id];
      const needsReauth = account.status === 'needs_reauth' ||
        (account.provider === 'gmail' && !tokenStatus?.connected);
      if (value && needsReauth && account.provider !== 'mock') {
        feedback.show('Yeniden bağlanın', 'Eşitlemeyi açmadan önce Gmail hesabını yeniden bağlayın.', 'warning');
        return;
      }
      const { error } = await supabase.from('mail_accounts').update({ sync_enabled: value }).eq('id', account.id);
      if (error) throw error;
    });

  const deleteMailAccount = async (account: MailAccount) => {
    const confirmed = await feedback.confirm(
      'Mail hesabını kaldır',
      `${account.label} hesabı ve bu hesaptan çekilmiş tüm mail özetleri silinsin mi?`,
      { confirmLabel: 'Hesabı kaldır', destructive: true },
    );
    if (!confirmed) return;
    await run(async () => {
      await forget(account.id);
      const { error } = await supabase.from('mail_accounts').delete().eq('id', account.id);
      if (error) throw error;
    });
  };

  const toggleNotifications = (on: boolean) =>
    run(async () => {
      if (on) {
        const perm = await N.requestPermissionsAsync();
        if (!perm.granted) {
          await openSettingsPrompt('Bildirim');
          return;
        }
      }
      await saveProfile({ notifications_enabled: on });
      await cancelAll();
      if (!on) return;

      const nowIso = new Date().toISOString();
      const [tasksRes, eventsRes] = await Promise.all([
        supabase
          .from('tasks')
          .select('id,title,due_at')
          .eq('is_completed', false)
          .gt('due_at', nowIso),
        supabase.from('events').select('id,title,starts_at').gt('starts_at', nowIso),
      ]);
      for (const r of tasksRes.data ?? []) {
        const id = await schedule(r.title, r.due_at);
        await supabase.from('tasks').update({ notification_id: id }).eq('id', r.id);
      }
      for (const r of eventsRes.data ?? []) {
        const id = await schedule(r.title, r.starts_at);
        await supabase.from('events').update({ notification_id: id }).eq('id', r.id);
      }
    });

  const requestPerm = (label: string, fn: () => Promise<{ granted: boolean }>) =>
    run(async () => {
      const res = await fn();
      if (res.granted) {
        feedback.show('İzin açık', `${label} iznini kapatmak isterseniz cihaz ayarlarını kullanabilirsiniz.`, 'success');
      } else {
        await openSettingsPrompt(label);
      }
    });

  return (
    <TabSwipeView>
    <ScrollView contentContainerStyle={[ui.scroll, { backgroundColor: COLORS.settingsSurface }]}>
      <Text style={[ui.title, { color: COLORS.settingsAccent }]}>İzin Merkezi</Text>

      <View style={[ui.card, { borderLeftWidth: 3, borderLeftColor: COLORS.settingsAccent }]}>
        <Text style={[ui.sectionTitle, { color: COLORS.settingsAccent }]}>Hesap</Text>
        <Text style={{ fontWeight: '600', color: COLORS.text }}>{profile.full_name || 'Öğrenci'}</Text>
        {!!email && <Text style={ui.subtitle}>{email}</Text>}
      </View>

      <View style={[ui.card, { borderLeftWidth: 3, borderLeftColor: COLORS.settingsAccent }]}>
        <Text style={[ui.sectionTitle, { color: COLORS.settingsAccent }]}>Görünüm</Text>
        <Text style={ui.subtitle}>Uygulama temasını seçin. Tercihiniz bu cihazda saklanır.</Text>
        <View style={ui.row}>
          {([
            { value: 'light', label: 'Açık tema' },
            { value: 'dark', label: 'Koyu tema' },
          ] as const).map((option) => {
            const selected = mode === option.value;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                disabled={themeBusy}
                onPress={() => void changeTheme(option.value)}
                style={[
                  ui.chip,
                  { flex: 1, alignItems: 'center', paddingVertical: 11 },
                  selected && {
                    backgroundColor: COLORS.settingsAction,
                    borderColor: COLORS.settingsAction,
                  },
                  themeBusy && { opacity: 0.6 },
                ]}
              >
                <Text style={[ui.chipText, selected && ui.chipTextActive]}>{option.label}</Text>
              </Pressable>
            );
          })}
        </View>
        {!!storageError && (
          <View style={ui.warningBanner}>
            <Text style={ui.warningText}>Tema tercihi saklanamadı: {storageError}</Text>
          </View>
        )}
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/privacy')}
        style={[ui.card, { borderLeftWidth: 3, borderLeftColor: COLORS.settingsAccent }]}
      >
        <Text style={[ui.sectionTitle, { color: COLORS.settingsAccent }]}>Gizlilik ve KVKK</Text>
        <Text style={ui.subtitle}>Kişisel verilerin işlenmesi ve haklarınız hakkında bilgi alın.</Text>
        <Text style={[ui.link, { color: COLORS.settingsAccent, textAlign: 'left', paddingHorizontal: 0 }]}>
          Aydınlatma metinlerini görüntüle →
        </Text>
      </Pressable>

      <View style={[ui.card, { borderLeftWidth: 3, borderLeftColor: COLORS.settingsAccent }]}>
        <Text style={[ui.sectionTitle, { color: COLORS.settingsAccent }]}>Gmail hesapları</Text>
        <Text style={ui.subtitle}>
          Gmail yalnızca salt okunur bağlanır. Jetonlar cihazda SecureStore’da tutulur ve Android uygulamasında yenilenir; gönderme, düzenleme, silme ve Gmail’de okundu işaretleme izni verilmez. Gerçek Gmail bağlantısı için Android geliştirme derlemesi gerekir.
        </Text>
        {mailAccounts.map((account) => {
          const tokenStatus = tokenStatuses[account.id];
          const unsupported = account.provider === 'outlook';
          const needsReauth = account.status === 'needs_reauth' ||
            (account.provider === 'gmail' && !tokenStatus?.connected);
          const badge = unsupported
            ? { label: 'Desteklenmiyor', bg: COLORS.settingsSurface, fg: COLORS.muted }
            : needsReauth
            ? { label: 'Yeniden bağlanmalı', bg: COLORS.warningBg, fg: COLORS.warningText }
            : account.status === 'error'
              ? { label: 'Hata', bg: COLORS.dangerBg, fg: COLORS.danger }
              : { label: 'Bağlı', bg: COLORS.successBg, fg: COLORS.success };
          return (
            <View key={account.id} style={[ui.card, { backgroundColor: COLORS.bg, gap: 8 }]}>
              <View style={ui.between}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: COLORS.text, fontWeight: '700' }}>{account.label}</Text>
                  <Text style={ui.subtitle}>
                    {account.email} · {account.provider === 'mock' ? 'Test hesabı' : account.provider === 'gmail' ? 'Gmail' : 'Outlook'}
                  </Text>
                </View>
                <View style={[ui.badge, { backgroundColor: badge.bg }]}>
                  <Text style={[ui.badgeText, { color: badge.fg }]}>{badge.label}</Text>
                </View>
              </View>
              {!!account.last_mail_sync_at && (
                <Text style={ui.subtitle}>Son kontrol: {formatTurkishDateTime(account.last_mail_sync_at)}</Text>
              )}
              <View style={ui.between}>
                <Text style={{ color: COLORS.text, fontWeight: '500' }}>Eşitleme açık</Text>
                <Switch
                  value={account.sync_enabled}
                  disabled={busy || unsupported}
                  onValueChange={(value) => toggleMailAccountSync(account, value)}
                  trackColor={{ false: COLORS.borderStrong, true: COLORS.settingsAction }}
                />
              </View>
              <View style={ui.row}>
                <Pressable
                  style={[ui.outlineButton, { flex: 1, borderColor: COLORS.settingsAccent }]}
                  disabled={busy}
                  onPress={() => reconnectMailAccount(account)}
                >
                  <Text style={[ui.outlineButtonText, { color: COLORS.settingsAccent }]}>
                    {unsupported ? 'Kullanılamıyor' : needsReauth ? 'Yeniden bağla' : 'Bağlantıyı yenile'}
                  </Text>
                </Pressable>
                <Pressable
                  style={[ui.dangerButton, { paddingHorizontal: 12 }]}
                  disabled={busy}
                  onPress={() => disconnectMailAccount(account)}
                >
                  <Text style={ui.dangerButtonText}>Bağlantıyı kes</Text>
                </Pressable>
              </View>
              <Pressable disabled={busy} onPress={() => deleteMailAccount(account)}>
                <Text style={[ui.link, { color: COLORS.danger, textAlign: 'left' }]}>Hesabı ve özetlerini kaldır</Text>
              </Pressable>
            </View>
          );
        })}
        <Text style={{ color: COLORS.text, fontWeight: '700' }}>Yeni Gmail hesabı ekle</Text>
        <TextInput
          value={newMailLabel}
          onChangeText={setNewMailLabel}
          placeholder="Hesap etiketi (ör. Kişisel Gmail)"
          placeholderTextColor={COLORS.muted}
          autoCapitalize="sentences"
          style={{ borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, padding: 12, color: COLORS.text }}
        />
        <View style={ui.row}>
          <Pressable
            style={[
              ui.button,
              { flex: 1, backgroundColor: COLORS.settingsAction },
              busy && ui.buttonDisabled,
            ]}
            disabled={busy}
            onPress={addMailAccount}
          >
            <Text style={ui.buttonText}>Google ile bağlan</Text>
          </Pressable>
        </View>
      </View>

      <View style={[ui.card, { borderLeftWidth: 3, borderLeftColor: COLORS.settingsAccent }]}>
        <View style={ui.between}>
          <Text style={[ui.sectionTitle, { color: COLORS.settingsAccent }]}>Yerel bildirimler</Text>
          <View style={[ui.badge, { backgroundColor: permBadgeStyle(notifPerm).backgroundColor }]}>
            <Text style={[ui.badgeText, { color: permBadgeStyle(notifPerm).color }]}>
              {permLabel(notifPerm)}
            </Text>
          </View>
        </View>
        <Text style={ui.subtitle}>
          Görev ve uygulama içi takvim etkinlikleri için 1 gün ve 1 saat önceden cihaz içi hatırlatma planlanır.
        </Text>
        <View style={ui.between}>
          <Text style={{ color: COLORS.text, fontWeight: '500' }}>Bildirim hatırlatmaları</Text>
          <Switch
            value={Boolean(profile.notifications_enabled)}
            disabled={busy}
            onValueChange={toggleNotifications}
            trackColor={{ false: COLORS.borderStrong, true: COLORS.settingsAction }}
          />
        </View>
      </View>

      <View style={[ui.card, { borderLeftWidth: 3, borderLeftColor: COLORS.settingsAccent }]}>
        <Text style={[ui.sectionTitle, { color: COLORS.settingsAccent }]}>Kamera ve galeri</Text>
        <View style={ui.between}>
          <Text style={{ color: COLORS.text, fontWeight: '500' }}>Kamera izni</Text>
          <View style={[ui.badge, { backgroundColor: permBadgeStyle(camPerm).backgroundColor }]}>
            <Text style={[ui.badgeText, { color: permBadgeStyle(camPerm).color }]}>
              {permLabel(camPerm)}
            </Text>
          </View>
        </View>
        <Pressable
          style={[ui.outlineButton, { borderColor: COLORS.settingsAccent }]}
          disabled={busy}
          onPress={() => requestPerm('Kamera', Picker.requestCameraPermissionsAsync)}
        >
          <Text style={[ui.outlineButtonText, { color: COLORS.settingsAccent }]}>Kamera iznini kontrol et / iste</Text>
        </Pressable>

        <View style={ui.divider} />

        <View style={ui.between}>
          <Text style={{ color: COLORS.text, fontWeight: '500' }}>Galeri izni</Text>
          <View style={[ui.badge, { backgroundColor: permBadgeStyle(libPerm).backgroundColor }]}>
            <Text style={[ui.badgeText, { color: permBadgeStyle(libPerm).color }]}>
              {permLabel(libPerm)}
            </Text>
          </View>
        </View>
        <Pressable
          style={[ui.outlineButton, { borderColor: COLORS.settingsAccent }]}
          disabled={busy}
          onPress={() => requestPerm('Galeri', Picker.requestMediaLibraryPermissionsAsync)}
        >
          <Text style={[ui.outlineButtonText, { color: COLORS.settingsAccent }]}>Galeri iznini kontrol et / iste</Text>
        </Pressable>

        <Pressable onPress={() => Linking.openSettings()}>
          <Text style={[ui.link, { color: COLORS.settingsAccent }]}>Cihaz ayarlarını aç</Text>
        </Pressable>
      </View>
    </ScrollView>
    </TabSwipeView>
  );
}
