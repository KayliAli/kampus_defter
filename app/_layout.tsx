import { Session } from '@supabase/supabase-js';
import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, AppState } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { FeedbackProvider } from '../src/lib/feedback';
import { supabase } from '../src/lib/supabase';
import { COLORS } from '../src/lib/ui';
import { ThemeProvider, useTheme } from '../src/lib/theme';
import { forget, sync } from '../src/services/mail';
import { cancelAll, initNotifications } from '../src/services/notifications';

export default function Root() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <RootContent />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function RootContent() {
  const { mode, ready: themeReady } = useTheme();
  const [session, setSession] = useState<Session | null>();

  useEffect(() => {
    initNotifications();
    const { data } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      if (event === 'SIGNED_OUT') {
        void forget().catch((error) => console.error('Mail token cleanup failed.', error));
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

  useEffect(() => {
    let previousState = AppState.currentState;
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'active' && previousState !== 'active' && session?.user.id) {
        sync();
      }
      previousState = state;
    });
    return () => app.remove();
  }, [session?.user.id]);

  return (
    <>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <FeedbackProvider>
        {!themeReady || session === undefined ? (
          <ActivityIndicator style={{ flex: 1, backgroundColor: COLORS.bg }} color={COLORS.primary} />
        ) : (
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Protected guard={!!session}>
              <Stack.Screen name="(tabs)" />
            </Stack.Protected>
            <Stack.Protected guard={!session}>
              <Stack.Screen name="(auth)/login" />
              <Stack.Screen name="(auth)/register" />
            </Stack.Protected>
            <Stack.Screen name="privacy" />
          </Stack>
        )}
      </FeedbackProvider>
    </>
  );
}
