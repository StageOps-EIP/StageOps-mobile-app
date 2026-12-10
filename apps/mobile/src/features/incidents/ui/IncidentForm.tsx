import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { useState } from 'react';
import { MODULE_LABEL } from '@shared/labels';
import type { Equipment, IncidentSeverity, Module } from '@shared/types';
import type { CreateIncidentInput } from '../usecases/incidentUsecases';
import { EquipmentPicker } from './EquipmentPicker';

// ─────────────────────────────────────────────
// Chip options
// ─────────────────────────────────────────────

interface ChipOption<T> {
  value: T;
  label: string;
  color: string;
  bg: string;
}

const MODULE_OPTIONS: ChipOption<Module>[] = [
  { value: 'lighting', label: MODULE_LABEL.lighting, color: '#fde68a', bg: '#1c1917' },
  { value: 'audio', label: MODULE_LABEL.audio, color: '#c4b5fd', bg: '#2e1065' },
  { value: 'stage', label: MODULE_LABEL.stage, color: '#94a3b8', bg: '#0f172a' },
];

const SEVERITY_OPTIONS: ChipOption<IncidentSeverity>[] = [
  { value: 'low', label: 'Faible', color: '#86efac', bg: '#14532d' },
  { value: 'medium', label: 'Moyenne', color: '#fcd34d', bg: '#451a03' },
  { value: 'high', label: 'Élevée', color: '#fca5a5', bg: '#450a0a' },
  { value: 'critical', label: 'Critique', color: '#f0abfc', bg: '#4a044e' },
];

// ─────────────────────────────────────────────
// Props
// ─────────────────────────────────────────────

export interface IncidentFormState {
  title: string;
  severity: IncidentSeverity;
  description: string;
}

export const EMPTY_FORM: IncidentFormState = {
  title: '',
  severity: 'medium',
  description: '',
};

interface Props {
  initialEquipmentId?: string;
  initialModule?: Module;
  submitting: boolean;
  error: string | null;
  onSubmit: (input: CreateIncidentInput) => void;
}

// ─────────────────────────────────────────────
// Chip row
// ─────────────────────────────────────────────

function ChipRow<T extends string>({
  options,
  selected,
  disabled,
  onSelect,
}: {
  options: ChipOption<T>[];
  selected: T;
  disabled: boolean;
  onSelect: (value: T) => void;
}) {
  return (
    <View style={styles.chipRow}>
      {options.map(opt => {
        const active = selected === opt.value;
        return (
          <TouchableOpacity
            key={opt.value}
            style={[styles.chip, active && { backgroundColor: opt.bg, borderColor: opt.color }]}
            onPress={() => onSelect(opt.value)}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={opt.label}
            accessibilityState={{ selected: active }}
          >
            <View style={[styles.chipDot, { backgroundColor: opt.color }]} />
            <Text style={[styles.chipLabel, active && { color: opt.color, fontWeight: '700' }]}>
              {opt.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

// ─────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────

export function IncidentForm({
  initialEquipmentId,
  initialModule,
  submitting,
  error,
  onSubmit,
}: Props) {
  const [form, setForm] = useState<IncidentFormState>(EMPTY_FORM);
  // The screen remounts the form (key) on each new prefill and after a successful submit.
  const [equipmentId, setEquipmentId] = useState<string | null>(initialEquipmentId || null);
  const [module, setModule] = useState<Module>(initialModule ?? 'lighting');

  const set = <K extends keyof IncidentFormState>(key: K, value: IncidentFormState[K]) =>
    setForm(prev => ({ ...prev, [key]: value }));

  const handleEquipmentSelect = (equipment: Equipment | null) => {
    setEquipmentId(equipment?.id ?? null);
    if (equipment) setModule(equipment.module);
  };

  const canSubmit = form.title.trim().length > 0 && !submitting;

  const handleSubmit = () => {
    if (!canSubmit) return;
    onSubmit({
      title: form.title,
      module,
      severity: form.severity,
      description: form.description,
      equipment_id: equipmentId ?? undefined,
    });
  };

  return (
    <View style={styles.wrapper}>
      {/* Equipment field */}
      <Text style={styles.label}>Équipement concerné</Text>
      <EquipmentPicker
        selectedId={equipmentId}
        disabled={submitting}
        onSelect={handleEquipmentSelect}
      />

      {/* Title */}
      <Text style={styles.label}>Titre *</Text>
      <TextInput
        style={styles.input}
        value={form.title}
        onChangeText={v => set('title', v)}
        placeholder="Ex : Console lumière HS"
        placeholderTextColor="#475569"
        accessibilityLabel="Titre de l'incident"
        returnKeyType="next"
        editable={!submitting}
      />

      {/* Module */}
      <Text style={styles.label}>Module</Text>
      <ChipRow
        options={MODULE_OPTIONS}
        selected={module}
        disabled={submitting}
        onSelect={setModule}
      />

      {/* Severity */}
      <Text style={styles.label}>Sévérité</Text>
      <ChipRow
        options={SEVERITY_OPTIONS}
        selected={form.severity}
        disabled={submitting}
        onSelect={value => set('severity', value)}
      />

      {/* Description */}
      <Text style={styles.label}>Description</Text>
      <TextInput
        style={[styles.input, styles.textarea]}
        value={form.description}
        onChangeText={v => set('description', v)}
        placeholder="Détail de l'incident…"
        placeholderTextColor="#475569"
        accessibilityLabel="Description de l'incident"
        multiline
        numberOfLines={4}
        textAlignVertical="top"
        editable={!submitting}
      />

      {/* Error */}
      {error && <Text style={styles.errorText}>{error}</Text>}

      {/* Submit */}
      <TouchableOpacity
        style={[styles.button, !canSubmit && styles.buttonDisabled]}
        onPress={handleSubmit}
        disabled={!canSubmit}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel="Enregistrer l'incident"
        accessibilityState={{ disabled: !canSubmit, busy: submitting }}
      >
        {submitting ? (
          <ActivityIndicator color="#0f172a" size="small" />
        ) : (
          <Text style={styles.buttonText}>Enregistrer</Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

// ─────────────────────────────────────────────
// Styles
// ─────────────────────────────────────────────

const styles = StyleSheet.create({
  wrapper: {
    gap: 0,
  },
  label: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748b',
    marginBottom: 6,
    marginTop: 20,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  input: {
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    color: '#e2e8f0',
  },
  textarea: {
    height: 110,
    textAlignVertical: 'top',
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
  },
  chip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: '#1e293b',
  },
  chipDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  chipLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: '#94a3b8',
  },
  errorText: {
    marginTop: 12,
    fontSize: 13,
    color: '#f87171',
    textAlign: 'center',
  },
  button: {
    marginTop: 28,
    backgroundColor: '#f97316',
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 50,
  },
  buttonDisabled: {
    opacity: 0.35,
  },
  buttonText: {
    color: '#0f172a',
    fontWeight: '700',
    fontSize: 15,
  },
});
