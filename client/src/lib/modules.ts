import type { Permission } from './types';

/** IRIMS modules shown in navigation. `permission` comes from server/src/shared/permissions.ts. */
export interface ModuleInfo {
  path: string;
  label: string;
  description: string;
  permission: Permission;
  requirements: string;
  sensitive?: boolean;
}

export const MODULES: ModuleInfo[] = [
  { path: '/', label: 'Dashboard', description: 'Overview of barangay records', permission: 'dashboard:view', requirements: 'Overview' },
  { path: '/residents', label: 'Residents', description: 'Register, search and update residents', permission: 'residents:read', requirements: 'FR-001, FR-002, FR-006, FR-007' },
  { path: '/households', label: 'Households', description: 'Households and their members', permission: 'households:read', requirements: 'FR-003, FR-004, FR-005' },
  { path: '/disaster-listings', label: 'Disaster Listing', description: 'Affected households and residents', permission: 'disaster-listings:read', requirements: 'FR-008' },
  { path: '/health-assessment', label: 'Health Assessment', description: 'Resident health assessment records', permission: 'health-assessment:read', requirements: 'FR-011', sensitive: true },
  { path: '/maternal-health', label: 'Maternal Health', description: 'Pregnancy and prenatal check-ups', permission: 'maternal-health:read', requirements: 'FR-009, FR-010', sensitive: true },
  { path: '/reports', label: 'Reports', description: 'Printable summaries and listings', permission: 'reports:read', requirements: 'FR-014' },
  { path: '/import', label: 'Import CSV', description: 'Add many residents and households from CSV files', permission: 'residents:import', requirements: 'OI-18 (provisional)' },
];
