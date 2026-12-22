import * as N from 'expo-notifications';
import { Platform } from 'react-native';
import { supabase } from '../lib/supabase';

let initialized = false;

export function initNotifications() {
  if (initialized) return;
  initialized = true;
  N.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  if (Platform.OS === 'android') {
    N.setNotificationChannelAsync('default', {
      name: 'Hatırlatmalar',
      importance: N.AndroidImportance.HIGH,
    }).catch(() => {});
  }
}

export async function schedule(title: string, iso: string | null | undefined): Promise<string | null> {
  if (!iso) return null;
  const targetMs = new Date(iso).getTime();
  if (!Number.isFinite(targetMs)) return null;

  initNotifications();
  const { data: profile } = await supabase
    .from('profiles')
    .select('notifications_enabled')
    .single();
  if (!profile?.notifications_enabled) return null;

  let perm = await N.getPermissionsAsync();
  if (!perm.granted) perm = await N.requestPermissionsAsync();
  if (!perm.granted) return null;

  if (Platform.OS === 'android') {
    await N.setNotificationChannelAsync('default', {
      name: 'Hatırlatmalar',
      importance: N.AndroidImportance.HIGH,
    });
  }

  const ids: string[] = [];
  for (const [ms, body] of [
    [86400000, '1 gün kaldı'],
    [3600000, '1 saat kaldı'],
  ] as const) {
    const date = new Date(targetMs - ms);
    if (date.getTime() > Date.now() + 1000) {
      const trigger =
        Platform.OS === 'android'
          ? { type: N.SchedulableTriggerInputTypes.DATE as const, date, channelId: 'default' }
          : { type: N.SchedulableTriggerInputTypes.DATE as const, date };
      const id = await N.scheduleNotificationAsync({
        content: { title, body },
        trigger,
      });
      ids.push(id);
    }
  }
  return ids.join(',') || null;
}

export async function cancel(ids?: string | null) {
  if (!ids) return;
  for (const id of ids.split(',').map((s) => s.trim()).filter(Boolean)) {
    try {
      await N.cancelScheduledNotificationAsync(id);
    } catch {
      // Zaten tetiklenmiş veya silinmiş bildirimler akışı bozmaz.
    }
  }
}

export async function cancelAll() {
  try {
    await N.cancelAllScheduledNotificationsAsync();
  } catch {
    // Sessizce geç.
  }
}
