import { Session } from '@supabase/supabase-js';
import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, AppState } from 'react-native';
import { supabase } from '../src/lib/supabase';
import { COLORS } from '../src/lib/ui';
import { forget, sync } from '../src/services/mail';
import { cancelAll, initNotifications } from '../src/services/notifications';

export default function Root() {
  const [session, setSession] = useState<Session | null>();

  useEffect(() => {
    initNotifications();
    const { data } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      if (event === 'SIGNED_OUT') {
        forget();
        cancelAll();
      }
    });
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'active') supabase.auth.startAutoRefresh();
      else supabase.auth.stopAutoRefresh();
    });
    return () => {
      data.subscription.unsubscribe();
      app.remove();
    };
  }, []);

  // Kilitlenmeyi önlemek için auth geri çağrısının dışında çalışır.
  useEffect(() => {
    if (session?.user.id) {
      sync();
    }
  }, [session?.user.id]);

  if (session === undefined) {
    return <ActivityIndicator style={{ flex: 1, backgroundColor: COLORS.bg }} color={COLORS.primary} />;
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!!session}>
        <Stack.Screen name="(tabs)" />
      </Stack.Protected>
      <Stack.Protected guard={!session}>
        <Stack.Screen name="(auth)/login" />
        <Stack.Screen name="(auth)/register" />
      </Stack.Protected>
    </Stack>
  );
}
