import { getAllEquipment } from '@infra/db/repos/equipmentRepo';
import { getAllIncidents, listRecentIncidents } from '@infra/db/repos/incidentRepo';
import type { Equipment, Incident } from '@shared/types';

// ─────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────

export interface DashboardStats {
  hs: number;
  aVerifier: number;
  operationnels: number;
  openIncidents: number;
}

// ─────────────────────────────────────────────
// Use-cases
// ─────────────────────────────────────────────

/** The 4 summary counts shown on the dashboard. Equipment under repair is not counted. */
export function computeDashboardStats(
  equipment: readonly Equipment[],
  incidents: readonly Incident[],
): DashboardStats {
  return {
    hs: equipment.filter(e => e.status === 'hs').length,
    aVerifier: equipment.filter(e => e.status === 'to-check').length,
    operationnels: equipment.filter(e => e.status === 'ok').length,
    openIncidents: incidents.filter(i => i.status === 'open' || i.status === 'in-progress').length,
  };
}

/**
 * Computes the 4 summary counts shown on the dashboard.
 * All reads hit the local SQLite DB — no network required.
 */
export async function getDashboardStats(): Promise<DashboardStats> {
  const [equipment, incidents] = await Promise.all([getAllEquipment(), getAllIncidents()]);
  return computeDashboardStats(equipment, incidents);
}

/**
 * Returns the `limit` most recently created incidents (last 24 h).
 */
export async function getRecentIncidents(limit = 3): Promise<Incident[]> {
  return listRecentIncidents(limit);
}
