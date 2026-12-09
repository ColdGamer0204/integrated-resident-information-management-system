import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hasPermission, ROLES, type Permission } from '../../server/src/shared/permissions';
import { startTestServer } from './test-server';

/**
 * Server-side access control for every API route × every role (FR-015, NFR-002, NFR-003, BR-005;
 * LW11 TC-005, TC-009, TC-011, TC-014). Bodies are deliberately invalid or point at missing records
 * so permitted write calls fail validation instead of changing data.
 */
let t: Awaited<ReturnType<typeof startTestServer>>;
beforeAll(async () => {
  t = await startTestServer();
});
afterAll(() => t.close());

const ROUTES: [method: string, path: string, needs: Permission[], body?: unknown][] = [
  ['GET', '/dashboard', ['dashboard:view']],
  ['GET', '/residents', ['residents:read']],
  ['GET', '/residents/res-0001', ['residents:read']],
  ['POST', '/residents', ['residents:read', 'residents:write'], {}],
  ['PUT', '/residents/res-0001', ['residents:read', 'residents:write'], {}],
  ['POST', '/residents/res-0001/status', ['residents:read', 'residents:write'], {}],
  ['POST', '/residents/res-0001/status-correction', ['residents:read', 'residents:correct-status'], {}],
  ['GET', '/households', ['households:read']],
  ['GET', '/households/hh-0001', ['households:read']],
  ['POST', '/households', ['households:read', 'households:write'], {}],
  ['PUT', '/households/hh-0001', ['households:read', 'households:write'], {}],
  ['POST', '/households/hh-0001/members', ['households:read', 'households:write'], {}],
  ['PUT', '/households/hh-0001/members/res-0001', ['households:read', 'households:write'], {}],
  ['DELETE', '/households/hh-0001/members/res-9999', ['households:read', 'households:write']],
  ['GET', '/disasters', ['disaster-listings:read']],
  ['GET', '/disasters/dis-0001', ['disaster-listings:read']],
  ['POST', '/disasters', ['disaster-listings:read', 'disaster-listings:write'], {}],
  ['PUT', '/disasters/dis-0001', ['disaster-listings:read', 'disaster-listings:write'], {}],
  ['GET', '/health-assessments', ['health-assessment:read']],
  ['GET', '/health-assessments/ha-0001', ['health-assessment:read']],
  ['POST', '/health-assessments', ['health-assessment:read', 'health-assessment:write'], {}],
  ['PUT', '/health-assessments/ha-0001', ['health-assessment:read', 'health-assessment:write'], {}],
  ['GET', '/pregnancies', ['maternal-health:read']],
  ['GET', '/pregnancies/preg-0001', ['maternal-health:read']],
  ['POST', '/pregnancies', ['maternal-health:read', 'maternal-health:write'], {}],
  ['PUT', '/pregnancies/preg-0001', ['maternal-health:read', 'maternal-health:write'], { gravida: -1 }],
  ['POST', '/pregnancies/preg-0001/status', ['maternal-health:read', 'maternal-health:write'], {}],
  ['POST', '/pregnancies/preg-0001/visits', ['maternal-health:read', 'maternal-health:write'], {}],
  ['GET', '/reports/residents', ['reports:read']],
  ['GET', '/reports/households', ['reports:read']],
  ['GET', '/reports/disasters', ['reports:read', 'disaster-listings:read']],
  ['GET', '/reports/health-assessments', ['reports:read', 'health-assessment:read']],
  ['GET', '/reports/maternal-health', ['reports:read', 'maternal-health:read']],
  ['POST', '/imports/csv/preview', ['residents:import'], {}],
  ['POST', '/imports/csv', ['residents:import'], {}],
];

describe('API permission matrix', () => {
  for (const [method, path, needs, body] of ROUTES) {
    it(`${method} ${path}`, async () => {
      expect((await t.call(null, method, path, body)).status).toBe(401);
      expect((await t.call(null, method, path, body, 'forged-or-expired-token')).status).toBe(401);

      for (const role of ROLES) {
        const res = await t.call(role, method, path, body);
        if (needs.every((p) => hasPermission(role, p))) {
          expect([401, 403], `${role} should be allowed`).not.toContain(res.status);
        } else {
          expect(res.status, `${role} should be denied`).toBe(403);
          // Access-denied responses carry only a message — no record data.
          expect(res.body).toEqual({ error: 'You do not have permission to access this record.' });
        }
      }
    });
  }
});

describe('health data is never exposed to non-health roles', () => {
  it('only Health Personnel hold health-assessment and maternal-health permissions', () => {
    for (const role of ROLES) {
      for (const p of ['health-assessment:read', 'health-assessment:write', 'maternal-health:read', 'maternal-health:write'] as const) {
        expect(hasPermission(role, p)).toBe(role === 'health');
      }
    }
  });

  it('no response an admin or staff user can open contains health or pregnancy data', async () => {
    const markers = [/"ha-\d/, /"preg-/, /"pv-/, /bloodPressure/, /gestationWeeks/, /"lmp"/, /"edd"/, /health assessment/i, /pregnan/i, /prenatal/i];
    for (const role of ['admin', 'personnel']) {
      for (const [method, path, needs] of ROUTES) {
        if (method !== 'GET' || !needs.every((p) => hasPermission(role, p))) continue;
        const body = (await t.call(role, 'GET', path)).body;
        if (path === '/dashboard') expect(body.pregnantResidents, `${role} dashboard pregnancy count`).toBeNull();
        // The dashboard always has the key "pregnantResidents" (null here); only real values count as a leak.
        const text = JSON.stringify(body).replace('"pregnantResidents":null', '');
        for (const m of markers) expect(text, `${role} GET ${path} leaked ${m}`).not.toMatch(m);
      }
    }
  });

  it('health role can open the health records it needs', async () => {
    expect((await t.call('health', 'GET', '/health-assessments')).body.length).toBeGreaterThan(0);
    expect((await t.call('health', 'GET', '/pregnancies')).body.length).toBeGreaterThan(0);
    expect((await t.call('health', 'GET', '/dashboard')).body.pregnantResidents).toBe(3);
  });

  it('a signed-out demo session can no longer be used', async () => {
    const { token } = (await t.call(null, 'POST', '/auth/demo-login', { role: 'health' })).body;
    expect((await t.call(null, 'GET', '/pregnancies', undefined, token)).status).toBe(200);
    expect((await t.call(null, 'POST', '/auth/logout', undefined, token)).status).toBe(200);
    expect((await t.call(null, 'GET', '/pregnancies', undefined, token)).status).toBe(401);
  });

  it('rejects demo sign-in for an unknown role', async () => {
    expect((await t.call(null, 'POST', '/auth/demo-login', { role: 'superuser' })).status).toBe(400);
  });
});
