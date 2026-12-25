import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { TabSwipeView } from '../../src/components/tab-swipe-view';
import { feedback } from '../../src/lib/feedback';
import { supabase } from '../../src/lib/supabase';
import { useTheme } from '../../src/lib/theme';
import { COLORS, ui } from '../../src/lib/ui';
import type { Profile as ProfileModel } from '../../src/types/models';

export default function Profile() {
  useTheme();
  const [profile, setProfile] = useState<Partial<ProfileModel>>({});
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [{ data: sessionData }, { data, error }] = await Promise.all([
        supabase.auth.getSession(),
        supabase.from('profiles').select('*').single(),
      ]);
      if (error) throw error;
      setEmail(sessionData.session?.user?.email ?? '');
      if (data) setProfile(data as ProfileModel);
    } catch (error) {
      feedback.show('Profil yüklenemedi', (error as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const signOut = async () => {
    const confirmed = await feedback.confirm(
      'Çıkış yapılsın mı?',
      'Cihazdaki mail bağlantısı ve planlı bildirimler temizlenir.',
      { confirmLabel: 'Çıkış yap', destructive: true },
    );
    if (!confirmed) return;
    const { error } = await supabase.auth.signOut();
    if (error) feedback.show('Çıkış yapılamadı', error.message, 'error');
  };

  return (
    <TabSwipeView>
      <ScrollView contentContainerStyle={[ui.scroll, { backgroundColor: COLORS.settingsSurface }]}>
        <View style={[ui.card, { alignItems: 'center', paddingVertical: 24 }]}>
          <View
            style={{
              width: 84,
              height: 84,
              borderRadius: 42,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: COLORS.primaryLight,
            }}
          >
            <Ionicons name="person" size={46} color={COLORS.primaryAccent} />
          </View>
          <Text style={[ui.sectionTitle, { marginTop: 8 }]}>
            {profile.full_name || 'Öğrenci'}
          </Text>
          {!!email && <Text style={ui.subtitle}>{email}</Text>}
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/settings')}
          style={[ui.card, { borderLeftWidth: 3, borderLeftColor: COLORS.settingsAccent }]}
        >
          <View style={ui.between}>
            <View style={[ui.row, { flex: 1, flexWrap: 'nowrap' }]}>
              <Ionicons name="settings-outline" size={22} color={COLORS.settingsAccent} />
              <View style={{ flex: 1 }}>
                <Text style={[ui.sectionTitle, { color: COLORS.settingsAccent }]}>Ayarlar</Text>
                <Text style={ui.subtitle}>Tema, bildirimler, Gmail ve izinler</Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={20} color={COLORS.muted} />
          </View>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          disabled={loading}
          onPress={signOut}
          style={[ui.dangerButton, { marginTop: 4 }]}
        >
          <View style={[ui.row, { justifyContent: 'center', flexWrap: 'nowrap' }]}>
            <Ionicons name="log-out-outline" size={20} color={COLORS.danger} />
            <Text style={ui.dangerButtonText}>Çıkış yap</Text>
          </View>
        </Pressable>
      </ScrollView>
    </TabSwipeView>
  );
}
