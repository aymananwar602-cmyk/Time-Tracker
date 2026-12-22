import { Tabs } from 'expo-router';
import { TabBar } from '@/components/TabBar';
import { ReminderProvider } from '@/lib/reminder-provider';

export default function TabsLayout() {
  return (
    <ReminderProvider>
      <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, animation: 'shift' }}>
        <Tabs.Screen name="index" options={{ title: 'Clock' }} />
        <Tabs.Screen name="shifts" options={{ title: 'Shifts' }} />
        <Tabs.Screen name="history" options={{ title: 'History' }} />
        <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
      </Tabs>
    </ReminderProvider>
  );
}
