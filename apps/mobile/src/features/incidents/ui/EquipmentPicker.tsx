import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { log } from '@infra/logging/log';
import { MODULE_LABEL } from '@shared/labels';
import type { Equipment } from '@shared/types';
import { listEquipmentOptions } from '../usecases/incidentUsecases';

export const LOAD_ERROR_MESSAGE = 'Impossible de charger la liste des équipements';

interface Props {
  selectedId: string | null;
  disabled: boolean;
  onSelect: (equipment: Equipment | null) => void;
}

function matches(eq: Equipment, term: string): boolean {
  return [eq.name, eq.location, eq.zone].some(v => v?.toLowerCase().includes(term));
}

export function EquipmentPicker({ selectedId, disabled, onSelect }: Props) {
  const [items, setItems] = useState<Equipment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  // Only the latest request may update the state (mount and opening can overlap).
  const requestRef = useRef(0);

  // Sets the state only after the read resolves, and only for the latest request.
  const fetchList = useCallback(async (request: number) => {
    try {
      const list = await listEquipmentOptions();
      if (request === requestRef.current) setItems(list);
    } catch (err) {
      log.warn('EquipmentPicker', 'Chargement des équipements impossible', err);
      if (request === requestRef.current) setError(LOAD_ERROR_MESSAGE);
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
  }, []);

  const load = useCallback(() => {
    const request = ++requestRef.current;
    setLoading(true);
    setError(null);
    void fetchList(request);
  }, [fetchList]);

  // Initial state is already "loading": the effect only starts the read.
  useEffect(() => {
    void fetchList(++requestRef.current);
  }, [fetchList]);

  const selected = selectedId ? items.find(eq => eq.id === selectedId) : undefined;

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return term ? items.filter(eq => matches(eq, term)) : items;
  }, [items, search]);

  const openPicker = () => {
    setSearch('');
    setOpen(true);
    // Refresh: equipment may have arrived through sync since the last load.
    load();
  };

  const close = () => {
    Keyboard.dismiss();
    setOpen(false);
  };

  const choose = (eq: Equipment | null) => {
    onSelect(eq);
    close();
  };

  let fieldText = 'Aucun équipement';
  if (selectedId) {
    if (selected) fieldText = selected.name;
    else if (loading) fieldText = 'Chargement…';
    else fieldText = 'Équipement indisponible';
  }

  return (
    <>
      <TouchableOpacity
        style={styles.field}
        onPress={openPicker}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel="Choisir l'équipement concerné"
        accessibilityValue={{ text: fieldText }}
        testID="equipment-picker-field"
      >
        <Text style={[styles.fieldText, !selected && styles.fieldPlaceholder]} numberOfLines={1}>
          {fieldText}
        </Text>
        <Ionicons name="chevron-down" size={18} color="#64748b" />
      </TouchableOpacity>
      {error && !open ? <Text style={styles.errorText}>{error}</Text> : null}

      <Modal visible={open} transparent animationType="slide" onRequestClose={close}>
        {/* A Modal is never resized by the keyboard (iOS, Android edge-to-edge): lift the
            sheet ourselves. When the window is already resized, there is no overlap left. */}
        <KeyboardAvoidingView behavior="padding" style={styles.keyboardAvoider}>
          <Pressable
            style={styles.backdrop}
            onPress={close}
            accessibilityRole="button"
            accessibilityLabel="Fermer la liste des équipements"
          />
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <Text style={styles.sheetTitle}>Équipement concerné</Text>

            <TextInput
              style={styles.search}
              value={search}
              onChangeText={setSearch}
              placeholder="Rechercher (nom, emplacement, zone)"
              placeholderTextColor="#475569"
              autoCorrect={false}
              accessibilityLabel="Rechercher un équipement"
            />

            <TouchableOpacity
              style={[styles.option, selectedId === null && styles.optionActive]}
              onPress={() => choose(null)}
              accessibilityRole="button"
              accessibilityLabel="Aucun équipement"
              accessibilityState={{ selected: selectedId === null }}
            >
              <Text style={styles.optionName}>Aucun équipement</Text>
              {selectedId === null && <Ionicons name="checkmark" size={18} color="#f97316" />}
            </TouchableOpacity>

            {error ? (
              <View style={styles.state}>
                <Text style={styles.errorText}>{error}</Text>
                <TouchableOpacity
                  style={styles.retry}
                  onPress={load}
                  accessibilityRole="button"
                  accessibilityLabel="Réessayer de charger les équipements"
                >
                  <Text style={styles.retryText}>Réessayer</Text>
                </TouchableOpacity>
              </View>
            ) : loading && items.length === 0 ? (
              <ActivityIndicator color="#f97316" style={styles.state} />
            ) : (
              <FlatList
                testID="equipment-picker-list"
                data={filtered}
                keyExtractor={eq => eq.id}
                keyboardShouldPersistTaps="handled"
                style={styles.list}
                ListEmptyComponent={<Text style={styles.emptyText}>Aucun équipement trouvé</Text>}
                renderItem={({ item }) => {
                  const active = item.id === selectedId;
                  return (
                    <TouchableOpacity
                      style={[styles.option, active && styles.optionActive]}
                      onPress={() => choose(item)}
                      accessibilityRole="button"
                      accessibilityLabel={item.name}
                      accessibilityState={{ selected: active }}
                    >
                      <View style={styles.optionInfo}>
                        <Text style={styles.optionName} numberOfLines={1}>
                          {item.name}
                        </Text>
                        <Text style={styles.optionMeta} numberOfLines={1}>
                          {[MODULE_LABEL[item.module], item.location].filter(Boolean).join(' · ')}
                        </Text>
                      </View>
                      {active && <Ionicons name="checkmark" size={18} color="#f97316" />}
                    </TouchableOpacity>
                  );
                }}
              />
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  fieldText: {
    flex: 1,
    fontSize: 15,
    color: '#e2e8f0',
  },
  fieldPlaceholder: {
    color: '#64748b',
  },
  keyboardAvoider: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    backgroundColor: '#00000088',
  },
  sheet: {
    maxHeight: '75%',
    // With the keyboard open, the backdrop shrinks first, then the list (see `list`).
    flexShrink: 1,
    backgroundColor: '#1e293b',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingBottom: 36,
    paddingTop: 12,
    gap: 4,
  },
  handle: {
    width: 40,
    height: 4,
    backgroundColor: '#475569',
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 16,
  },
  sheetTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#f1f5f9',
    marginBottom: 12,
  },
  search: {
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    color: '#e2e8f0',
    marginBottom: 8,
  },
  list: {
    flexGrow: 0,
    // Keeps the title and the search field visible when space runs out.
    flexShrink: 1,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  optionActive: {
    backgroundColor: '#0f172a',
  },
  optionInfo: {
    flex: 1,
  },
  optionName: {
    flex: 1,
    fontSize: 15,
    color: '#e2e8f0',
    fontWeight: '500',
  },
  optionMeta: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  state: {
    marginTop: 16,
    alignItems: 'center',
    gap: 10,
  },
  errorText: {
    marginTop: 6,
    fontSize: 13,
    color: '#f87171',
    textAlign: 'center',
  },
  retry: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#334155',
  },
  retryText: {
    color: '#e2e8f0',
    fontWeight: '600',
    fontSize: 14,
  },
  emptyText: {
    marginTop: 12,
    fontSize: 13,
    color: '#64748b',
    textAlign: 'center',
  },
});
