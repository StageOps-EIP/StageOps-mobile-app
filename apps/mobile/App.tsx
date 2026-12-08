import { StatusBar } from 'expo-status-bar';
import { RootNavigator } from '@presentation/navigation/RootNavigator';
import { AppProviders } from '@presentation/AppProviders';

export default function App() {
  return (
    <AppProviders>
      <RootNavigator />
      <StatusBar style="auto" />
    </AppProviders>
  );
}
