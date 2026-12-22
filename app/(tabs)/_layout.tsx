import { Tabs } from 'expo-router';
export default function Layout() {
  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: '#2F6F5E' }}>
      <Tabs.Screen name="index" options={{ title: 'Bugün' }} />
      <Tabs.Screen name="planner" options={{ title: 'Planlayıcı' }} />
      <Tabs.Screen name="notes" options={{ title: 'Notlar' }} />
      <Tabs.Screen name="inbox" options={{ title: 'Gelen Kutusu' }} />
      <Tabs.Screen name="settings" options={{ title: 'Ayarlar' }} />
    </Tabs>
  );
}
