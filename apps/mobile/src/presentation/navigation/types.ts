import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps, NavigatorScreenParams } from '@react-navigation/native';
import type { Module } from '@shared/types';

// ────────────────────────────────────────────────
// Root Stack
// ────────────────────────────────────────────────
export type RootStackParamList = {
  /** Shown alone while signed out. */
  Login: undefined;
  Tabs: NavigatorScreenParams<TabParamList> | undefined;
  EquipmentDetails: { equipmentId: string };
};

// ────────────────────────────────────────────────
// Bottom Tabs
// ────────────────────────────────────────────────
export type TabParamList = {
  Dashboard: undefined;
  Inventory: undefined;
  /**
   * `openedAt` changes on every opening from an equipment sheet, so the form is
   * prefilled again even when the same equipment is reported twice.
   */
  IncidentCreate: { equipmentId?: string; module?: Module; openedAt?: number } | undefined;
  SyncQueue: undefined;
  Settings: undefined;
};

// ────────────────────────────────────────────────
// Typed screen props helpers
// ────────────────────────────────────────────────
export type RootStackScreenProps<T extends keyof RootStackParamList> = NativeStackScreenProps<
  RootStackParamList,
  T
>;

export type TabScreenProps<T extends keyof TabParamList> = CompositeScreenProps<
  BottomTabScreenProps<TabParamList, T>,
  NativeStackScreenProps<RootStackParamList>
>;

// Global type augmentation for useNavigation()
declare global {
  namespace ReactNavigation {
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    interface RootParamList extends RootStackParamList {}
  }
}
