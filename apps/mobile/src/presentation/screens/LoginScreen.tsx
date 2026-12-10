import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import type { RootStackScreenProps } from '@presentation/navigation/types';
import { LoginForm } from '@features/auth/ui/LoginForm';
import {
  describeSignInError,
  signIn,
  validateSignInInput,
} from '@features/auth/usecases/authUsecases';

type Props = RootStackScreenProps<'Login'>;

export function LoginScreen(_: Props) {
  const insets = useSafeAreaInsets();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // On success the navigator replaces this screen with the app: nothing to do here.
  const handleSubmit = async (email: string, password: string) => {
    const invalid = validateSignInInput(email, password);
    if (invalid) {
      setError(invalid);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await signIn(email, password);
    } catch (err) {
      setError(describeSignInError(err));
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 48, paddingBottom: insets.bottom + 40 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <Ionicons name="construct-outline" size={28} color="#f97316" />
          <Text style={styles.title}>StageOps</Text>
        </View>
        <Text style={styles.subtitle}>Connectez-vous pour accéder à l’application.</Text>

        <LoginForm submitting={submitting} error={error} onSubmit={handleSubmit} />

        <Text style={styles.hint}>
          La première connexion demande du réseau. Ensuite, l’application reste utilisable hors
          ligne.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#0f172a',
  },
  content: {
    padding: 24,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: '#f1f5f9',
  },
  subtitle: {
    marginTop: 8,
    fontSize: 15,
    color: '#94a3b8',
  },
  hint: {
    marginTop: 24,
    fontSize: 12,
    color: '#64748b',
    textAlign: 'center',
  },
});
