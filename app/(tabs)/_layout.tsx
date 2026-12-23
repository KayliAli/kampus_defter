import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../../src/lib/ui';

export default function Layout() {
  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: COLORS.primary, tabBarInactiveTintColor: COLORS.muted }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Ana sayfa',
          tabBarIcon: ({ focused, size }) => (
            <Ionicons name="home-outline" color={focused ? COLORS.primary : COLORS.muted} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="planner"
        options={{
          title: 'Planlayıcı',
          tabBarIcon: ({ focused, size }) => (
            <Ionicons name="calendar-outline" color={focused ? COLORS.primary : COLORS.muted} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="notes"
        options={{
          title: 'Notlar',
          tabBarIcon: ({ focused, size }) => (
            <Ionicons name="document-text-outline" color={focused ? COLORS.primary : COLORS.muted} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="inbox"
        options={{
          title: 'Gelen Kutusu',
          tabBarIcon: ({ focused, size }) => (
            <Ionicons name="mail-outline" color={focused ? COLORS.primary : COLORS.muted} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Ayarlar',
          tabBarIcon: ({ focused, size }) => (
            <Ionicons name="settings-outline" color={focused ? COLORS.primary : COLORS.muted} size={size} />
          ),
        }}
      />
    </Tabs>
  );
}
