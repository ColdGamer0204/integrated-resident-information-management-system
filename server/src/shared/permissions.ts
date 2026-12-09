/**
 * Role → permission map (FR-015, NFR-002, NFR-003, BR-005).
 *
 * PROVISIONAL: role names and access follow SRS v0.3 §2.3 and must be confirmed
 * with the barangay (AD-002). Health and maternal-health data are NOT granted to
 * the administrator by default — SRS: "sensitive health access only if formally authorized".
 */
export const ROLES = ['admin', 'personnel', 'health'] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = [
  'dashboard:view',
  'residents:read',
  'residents:write',
  // Correcting a mistaken status (e.g. wrongly marked deceased). Administrator only — PROVISIONAL (OI-15).
  'residents:correct-status',
  // Bulk import of residents and households from CSV files. Administrator only — PROVISIONAL (OI-18).
  'residents:import',
  'households:read',
  'households:write',
  'disaster-listings:read',
  'disaster-listings:write',
  'reports:read',
  'health-assessment:read',
  'health-assessment:write',
  'maternal-health:read',
  'maternal-health:write',
  'users:manage',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  // Barangay Official / Administrator
  admin: [
    'dashboard:view',
    'residents:read',
    'residents:write',
    'residents:correct-status',
    'residents:import',
    'households:read',
    'households:write',
    'disaster-listings:read',
    'disaster-listings:write',
    'reports:read',
    'users:manage',
  ],
  // Authorized Barangay Personnel
  personnel: [
    'dashboard:view',
    'residents:read',
    'residents:write',
    'households:read',
    'households:write',
    'disaster-listings:read',
    'disaster-listings:write',
    'reports:read',
  ],
  // Barangay Health Worker / Authorized Health Personnel
  // ponytail: read access to residents/households so health records can be linked to a resident,
  // and reports:read for health/maternal reports; confirm with RHU (OI-03).
  health: [
    'dashboard:view',
    'residents:read',
    'households:read',
    'reports:read',
    'health-assessment:read',
    'health-assessment:write',
    'maternal-health:read',
    'maternal-health:write',
  ],
};

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}

export function hasPermission(role: Role | null | undefined, permission: Permission): boolean {
  return !!role && ROLE_PERMISSIONS[role].includes(permission);
}
