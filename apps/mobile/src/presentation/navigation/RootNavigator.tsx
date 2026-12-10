import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { RootStackParamList } from './types';
import { TabNavigator } from './TabNavigator';
import { useSession } from '@features/auth/ui/useSession';
import { EquipmentDetailsScreen } from '@presentation/screens/EquipmentDetailsScreen';
import { LoginScreen } from '@presentation/screens/LoginScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();

export function RootNavigator() {
  const session = useSession();

  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          {session.status === 'signed-in' ? (
            <>
              {/* Main tabs */}
              <Stack.Screen name="Tabs" component={TabNavigator} />

              {/* Detail screens pushed on top of tabs */}
              <Stack.Screen
                name="EquipmentDetails"
                component={EquipmentDetailsScreen}
                options={{ headerShown: true, title: 'Équipement' }}
              />
            </>
          ) : (
            // Signing in or out swaps the whole screen set: no way back with the back gesture.
            <Stack.Screen name="Login" component={LoginScreen} />
          )}
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
