import { Tabs } from 'expo-router'

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#D9480F',
        tabBarInactiveTintColor: '#6B675E',
        tabBarStyle: {
          minHeight: 56,
          backgroundColor: '#FFFFFF',
          borderTopColor: '#E5E2DA',
          borderTopWidth: 1,
          paddingBottom: 6,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Counter' }} />
      <Tabs.Screen name="customers" options={{ title: 'Customers' }} />
      <Tabs.Screen name="inventory" options={{ title: 'Stock' }} />
      <Tabs.Screen name="audit" options={{ title: 'Audit' }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
    </Tabs>
  )
}
