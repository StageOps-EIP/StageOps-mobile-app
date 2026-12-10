import { View, Text, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { TabScreenProps } from '@presentation/navigation/types';
import { useSession } from '@features/auth/ui/useSession';
import { signOut } from '@features/auth/usecases/authUsecases';
import { API_BASE_URL } from '@shared/constants';

type Props = TabScreenProps<'Settings'>;

export function SettingsPlaceholderScreen(_: Props) {
  const insets = useSafeAreaInsets();
  const session = useSession();

  const confirmSignOut = () => {
    Alert.alert(
      'Se déconnecter ?',
      'Sans réseau, vous ne pourrez pas vous reconnecter avant son retour. Les données du téléphone sont conservées.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Se déconnecter',
          style: 'destructive',
          onPress: () => {
            signOut().catch((err: unknown) => {
              Alert.alert('Déconnexion impossible', (err as Error).message ?? 'Erreur inconnue');
            });
          },
        },
      ],
    );
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <Text style={styles.title}>Réglages</Text>
      <Text style={styles.subtitle}>Configuration de l’application</Text>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Compte</Text>
        <Text style={styles.sectionValue}>
          {session.status === 'signed-in' ? session.email : 'Non connecté'}
        </Text>
        <TouchableOpacity
          style={styles.signOutButton}
          onPress={confirmSignOut}
          accessibilityRole="button"
          accessibilityLabel="Se déconnecter"
        >
          <Text style={styles.signOutText}>Se déconnecter</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>API</Text>
        <Text style={styles.sectionValue}>{API_BASE_URL}</Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Version</Text>
        <Text style={styles.sectionValue}>1.0.0</Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Mode</Text>
        <Text style={styles.sectionValue}>Offline-first</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f9fafb', padding: 16 },
  title: { fontSize: 22, fontWeight: '700', color: '#111827', marginBottom: 4 },
  subtitle: { fontSize: 14, color: '#6b7280', marginBottom: 24 },
  section: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    marginBottom: 8,
  },
  sectionTitle: { fontSize: 12, color: '#6b7280', textTransform: 'uppercase', letterSpacing: 0.5 },
  sectionValue: { fontSize: 15, color: '#111827', fontWeight: '500', marginTop: 2 },
  signOutButton: {
    marginTop: 12,
    alignSelf: 'flex-start',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#fecaca',
    backgroundColor: '#fef2f2',
  },
  signOutText: { fontSize: 14, color: '#b91c1c', fontWeight: '600' },
});
