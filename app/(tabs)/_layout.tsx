import { router, Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Image, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../src/lib/theme';
import { COLORS } from '../../src/lib/ui';

const tabItems = [
  { name: 'index', title: 'Ana sayfa', icon: 'home-outline' },
  { name: 'planner', title: 'Planım', icon: 'calendar-outline' },
  { name: 'events', title: 'Etkinlik', icon: 'school-outline' },
  { name: 'notes', title: 'Notlar', icon: 'document-text-outline' },
  { name: 'inbox', title: 'Gelen kutusu', icon: 'mail-outline' },
] as const;

export default function Layout() {
  useTheme();
  const insets = useSafeAreaInsets();
  const pageAccents: Record<string, string> = {
    index: COLORS.primaryAccent,
    planner: COLORS.plannerAccent,
    events: COLORS.inboxAccent,
    notes: COLORS.notesAccent,
    inbox: COLORS.inboxAccent,
    settings: COLORS.settingsAccent,
    profile: COLORS.settingsAccent,
  };

  return (
    <Tabs
      screenOptions={({ route }) => ({
        headerShown: true,
        headerTitleAlign: 'left',
        headerTitle: () => (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
            <Image
              source={require('../../assets/uygulama_logo_icon.png')}
              style={{ width: 32, height: 32 }}
              resizeMode="contain"
              accessibilityLabel="Kampüs Defter logosu"
            />
            <Text style={{ color: COLORS.primaryDark, fontSize: 18, fontWeight: '700' }}>
              Kampüs Defter
            </Text>
          </View>
        ),
        headerStyle: {
          backgroundColor: COLORS.headerSurface,
          borderBottomColor: COLORS.navigationBorder,
          borderBottomWidth: 1,
        },
        headerShadowVisible: false,
        headerRight: () => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Profil"
            hitSlop={8}
            onPress={() => router.push('/profile')}
            style={{
              width: 40,
              height: 40,
              alignItems: 'center',
              justifyContent: 'center',
              marginRight: 10,
              borderRadius: 20,
              backgroundColor: COLORS.navigationHighlight,
            }}
          >
            <Ionicons name="person-circle-outline" size={26} color={COLORS.primaryAccent} />
          </Pressable>
        ),
        tabBarActiveTintColor: pageAccents[route.name] ?? COLORS.primaryAccent,
        tabBarInactiveTintColor: COLORS.muted,
        tabBarStyle: {
          backgroundColor: COLORS.tabBarSurface,
          borderTopColor: COLORS.navigationBorder,
          borderTopWidth: 1,
          paddingTop: 4,
          paddingBottom: Math.max(insets.bottom, 6),
          height: 62 + Math.max(insets.bottom, 6),
          elevation: 8,
          shadowColor: '#070B12',
          shadowOffset: { width: 0, height: -3 },
          shadowOpacity: 0.1,
          shadowRadius: 10,
        },
        tabBarLabelStyle: { fontSize: 9, fontWeight: '600', marginBottom: 1 },
        tabBarIconStyle: { marginTop: 1 },
      })}
    >
      {tabItems.map(({ name, title, icon }) => {
        const accent = pageAccents[name] ?? COLORS.primaryAccent;
        return (
          <Tabs.Screen
            key={name}
            name={name}
            options={{
              title,
              tabBarLabel: ({ focused, color }) => (
                <Text
                  numberOfLines={1}
                  style={{
                    maxWidth: 68,
                    color,
                    fontSize: focused ? 10 : 9,
                    fontWeight: focused ? '800' : '500',
                  }}
                >
                  {title}
                </Text>
              ),
              tabBarIcon: ({ focused, size }) => (
                <View
                  style={{
                    minWidth: 46,
                    height: 28,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: 16,
                    backgroundColor: focused ? COLORS.navigationHighlight : 'transparent',
                  }}
                >
                  <Ionicons
                    name={icon}
                    color={focused ? accent : COLORS.muted}
                    size={focused ? size + 1 : size}
                  />
                </View>
              ),
              tabBarItemStyle: { paddingHorizontal: 0 },
            }}
          />
        );
      })}
      <Tabs.Screen name="settings" options={{ href: null }} />
      <Tabs.Screen name="profile" options={{ href: null }} />
    </Tabs>
  );
}
