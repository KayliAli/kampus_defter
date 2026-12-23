import * as Picker from 'expo-image-picker';
import * as N from 'expo-notifications';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { formatTurkishDateTime } from '../../src/lib/date';
import { feedback } from '../../src/lib/feedback';
import { userId } from '../../src/lib/image';
import { supabase } from '../../src/lib/supabase';
import { useTheme } from '../../src/lib/theme';
import { COLORS, ui } from '../../src/lib/ui';
import { TabSwipeView } from '../../src/components/tab-swipe-view';
import { connect, forget, getMailConnectionStatus } from '../../src/services/mail';
import { cancelAll, schedule } from '../../src/services/notifications';
import type { MailConnectionStatus, Profile } from '../../src/types/models';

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
  const [mailStatus, setMailStatus] = useState<MailConnectionStatus>({
    connected: false,
    expired: false,
    expiresAt: null,
    hasRefreshToken: false,
  });
  const [notifPerm, setNotifPerm] = useState<PermStatus>('undetermined');
  const [camPerm, setCamPerm] = useState<PermStatus>('undetermined');
  const [libPerm, setLibPerm] = useState<PermStatus>('undetermined');
  const [busy, setBusy] = useState(false);
  const [themeBusy, setThemeBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [{ data: sessionData }, profRes, mStatus, nPerm, cPerm, lPerm] = await Promise.all([
        supabase.auth.getSession(),
        supabase.from('profiles').select('*').single(),
        getMailConnectionStatus(),
        N.getPermissionsAsync(),
        Picker.getCameraPermissionsAsync(),
        Picker.getMediaLibraryPermissionsAsync(),
      ]);
      if (profRes.error) throw profRes.error;
      setEmail(sessionData.session?.user?.email ?? '');
      if (profRes.data) setProfile(profRes.data as Profile);
      setMailStatus(mStatus);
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

  const connectMail = () =>
    run(async () => {
      const ok = await connect();
      if (!ok) {
        feedback.show('İptal edildi', 'Gmail bağlantısı tamamlanmadı.', 'warning');
        return;
      }
      await saveProfile({ mail_provider: 'google', mail_sync_enabled: true });
      feedback.show('Bağlandı', 'Gmail salt okunur erişimle bağlandı.', 'success');
    });

  const disconnectMail = async () => {
    const confirmed = await feedback.confirm(
      'Mail bağlantısını kes',
      'Cihazdaki OAuth jetonu silinecek ve açılışta mail taraması kapatılacak.',
      { confirmLabel: 'Bağlantıyı kes', destructive: true },
    );
    if (!confirmed) return;
    await run(async () => {
      await forget();
      await saveProfile({ mail_provider: null, mail_sync_enabled: false });
    });
  };

  const toggleMailSync = (value: boolean) =>
    run(async () => {
      if (value && !mailStatus.connected) {
        feedback.show('Mail bağlı değil', 'Açılışta tarama yapabilmek için önce Gmail’i bağlayın.', 'warning');
        return;
      }
      await saveProfile({ mail_sync_enabled: value });
    });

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

  const mailBadgeText = !mailStatus.connected
    ? 'Bağlı değil'
    : mailStatus.expired && !mailStatus.hasRefreshToken
      ? 'Süresi doldu — Tekrar Bağla'
      : 'Bağlı';
  const mailBadgeColors = !mailStatus.connected
    ? { backgroundColor: COLORS.settingsSurface, color: COLORS.settingsAccent }
    : mailStatus.expired && !mailStatus.hasRefreshToken
      ? { backgroundColor: COLORS.warningBg, color: COLORS.warningText }
      : { backgroundColor: COLORS.successBg, color: COLORS.success };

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
        <View style={ui.between}>
          <Text style={[ui.sectionTitle, { color: COLORS.settingsAccent }]}>Mail bağlantısı</Text>
          <View style={[ui.badge, { backgroundColor: mailBadgeColors.backgroundColor }]}>
            <Text style={[ui.badgeText, { color: mailBadgeColors.color }]}>{mailBadgeText}</Text>
          </View>
        </View>
        <Text style={ui.subtitle}>
          OAuth erişim jetonu yalnızca bu cihazda şifreli olarak saklanır; veritabanına yazılmaz.
        </Text>
        {!!profile.last_mail_sync_at && (
          <Text style={ui.subtitle}>Son tarama: {formatTurkishDateTime(profile.last_mail_sync_at)}</Text>
        )}
        <View style={ui.between}>
          <Text style={{ color: COLORS.text, fontWeight: '500' }}>Açılışta mail kontrolü</Text>
          <Switch
            value={Boolean(profile.mail_sync_enabled)}
            disabled={busy}
            onValueChange={toggleMailSync}
            trackColor={{ false: COLORS.borderStrong, true: COLORS.settingsAction }}
          />
        </View>
        <View style={ui.row}>
          <Pressable
            style={[
              ui.button,
              { flex: 1, backgroundColor: COLORS.settingsAction },
              busy && ui.buttonDisabled,
            ]}
            disabled={busy}
            onPress={connectMail}
          >
            <Text style={ui.buttonText}>{mailStatus.connected ? 'Tekrar bağla' : 'Gmail’i bağla'}</Text>
          </Pressable>
          {mailStatus.connected && (
            <Pressable style={[ui.dangerButton, { paddingHorizontal: 14 }]} disabled={busy} onPress={disconnectMail}>
              <Text style={ui.dangerButtonText}>Bağlantıyı kes</Text>
            </Pressable>
          )}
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
