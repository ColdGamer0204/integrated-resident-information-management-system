import { describe, expect, it, vi } from 'vitest';
import { requirePermission } from '../../server/src/request-handler/index';
import { hasPermission, ROLES } from '../../server/src/shared/permissions';

// FR-015, NFR-002, NFR-003, BR-005 — supports LW11 TC-005 / TC-009 / TC-011.
describe('role permissions', () => {
  it('restricts health and maternal-health records to the health role only', () => {
    for (const role of ROLES) {
      const expected = role === 'health';
      expect(hasPermission(role, 'maternal-health:read')).toBe(expected);
      expect(hasPermission(role, 'health-assessment:read')).toBe(expected);
    }
  });

  it('allows the bulk CSV import to the Administrator only (OI-18)', () => {
    for (const role of ROLES) expect(hasPermission(role, 'residents:import')).toBe(role === 'admin');
  });

  it('denies everything when no role is assigned', () => {
    expect(hasPermission(null, 'dashboard:view')).toBe(false);
  });

  it('request handler returns 403 for a role without permission and calls next() when allowed', () => {
    const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };
    const next = vi.fn();

    requirePermission('maternal-health:read')({ user: { id: '1', email: 'a', role: 'personnel' } } as any, res as any, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();

    requirePermission('maternal-health:read')({ user: { id: '2', email: 'b', role: 'health' } } as any, res as any, next);
    expect(next).toHaveBeenCalledOnce();
  });
});
