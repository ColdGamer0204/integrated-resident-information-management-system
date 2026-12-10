import { existsSync, readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// Runs the real IRIMS API with Supabase configured, against an in-memory fake of the Supabase API
// (no network, no real project). Env must be set before any server module loads, hence vi.hoisted.
const env = vi.hoisted(() => {
  process.env.SUPABASE_URL = 'https://fake-project.supabase.test';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'fake-service-role-key-for-tests';
  process.env.IRIMS_DATA_FILE = `${process.env.TEMP ?? process.env.TMPDIR ?? '/tmp'}/irims-supabase-mode-${Date.now()}.json`;
  return { client: undefined as unknown };
});
vi.mock('../../server/src/data-access/supabase-client', () => ({ getSupabaseAdmin: () => env.client }));

import { createApp } from '../../server/src/app';
import { toRow } from '../../server/src/data-access/supabase-store';
import type { LocalDatabase } from '../../server/src/shared/types';
import { createFakeSupabase } from './fake-supabase';

const seed = JSON.parse(readFileSync(join(__dirname, '../../database/seeds/sample-data.json'), 'utf8')) as LocalDatabase;
const fake = createFakeSupabase(
  {
    residents: seed.residents.map(toRow),
    resident_status_history: seed.statusHistory.map(toRow),
    households: seed.households.map(toRow),
    household_memberships: seed.householdMemberships.map(toRow),
    disasters: seed.disasters.map(({ affectedHouseholdIds: _ids, ...d }) => toRow(d)),
    disaster_affected_households: seed.disasters.flatMap((d) => d.affectedHouseholdIds.map((household_id) => ({ disaster_id: d.id, household_id }))),
    health_assessments: seed.healthAssessments.map(toRow),
    pregnancies: seed.pregnancies.map(toRow),
    prenatal_visits: seed.prenatalVisits.map(toRow),
    activity_log: seed.activities.map(toRow),
  },
  {
    'tok-admin': { id: 'u-admin', email: 'admin@barangay.test', role: 'admin' },
    'tok-staff': { id: 'u-staff', email: 'staff@barangay.test', role: 'personnel' },
    'tok-health': { id: 'u-health', email: 'health@barangay.test', role: 'health' },
    'tok-norole': { id: 'u-none', email: 'none@barangay.test', role: '' },
  },
);
env.client = fake.client;

let server: ReturnType<ReturnType<typeof createApp>['listen']>;
let base = '';
beforeAll(async () => {
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://localhost:${(server.address() as AddressInfo).port}/api`;
});
afterAll(() => server.close());

async function call(token: string | null, method: string, path: string, body?: unknown) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}
const row = (table: string, id: string) => fake.tables[table].find((r) => r.id === id)!;

describe('IRIMS API with Supabase configured', () => {
  it('reports Supabase as the data store and auth mode, and turns demo sign-in off', async () => {
    expect((await call(null, 'GET', '/health')).body).toMatchObject({ supabaseConfigured: true, authMode: 'supabase', dataStore: 'supabase' });
    expect((await call(null, 'GET', '/auth/config')).body).toEqual({ mode: 'supabase', demoAccounts: [] });
    expect((await call(null, 'POST', '/auth/demo-login', { role: 'admin' })).status).toBe(404);
  });

  it('accepts only valid Supabase sessions and takes the role from app_metadata', async () => {
    expect((await call(null, 'GET', '/residents')).status).toBe(401);
    expect((await call('forged', 'GET', '/residents')).status).toBe(401);
    expect((await call('tok-norole', 'GET', '/residents')).status).toBe(403);
    expect((await call('tok-health', 'GET', '/auth/me')).body).toMatchObject({ role: 'health', email: 'health@barangay.test' });
  });

  it('lists and reads residents from Supabase', async () => {
    expect((await call('tok-admin', 'GET', '/residents?page=1')).body.total).toBe(32);
    const r = (await call('tok-admin', 'GET', '/residents/res-0002')).body;
    expect(r).toMatchObject({ id: 'res-0002', householdNumber: 'HH-0001' });
    expect(r.statusHistory.length).toBeGreaterThan(0);
  });

  it('registers a resident into the residents, status history and activity tables', async () => {
    const created = await call('tok-staff', 'POST', '/residents', {
      firstName: 'Supa', middleName: '', lastName: 'Base', suffix: '', sex: 'female', birthDate: '1999-09-09', civilStatus: 'single',
      purok: 'Purok Yakal', address: '', contactNumber: '', occupation: '', educationalAttainment: '', religion: '', isPwd: false, is4psMember: true,
    });
    expect(created.status).toBe(201);
    const stored = row('residents', created.body.id);
    expect(stored).toMatchObject({ first_name: 'Supa', birth_date: '1999-09-09', is_4ps_member: true, status: 'active', household_id: null });
    expect(fake.tables.resident_status_history.some((h) => h.resident_id === created.body.id && h.to_status === 'active')).toBe(true);
    expect(fake.tables.activity_log.some((a) => a.entity_id === created.body.id && a.user_email === 'staff@barangay.test')).toBe(true);
  });

  it('changes status and ends the household membership in Supabase (LW4 FR-08)', async () => {
    const res = await call('tok-staff', 'POST', '/residents/res-0019/status', { status: 'transferred-out', effectiveDate: '2026-12-01', reason: 'Moved', endHouseholdMembership: true });
    expect(res.status).toBe(200);
    expect(row('residents', 'res-0019')).toMatchObject({ status: 'transferred-out', household_id: null, relationship_to_head: null });
    const membership = fake.tables.household_memberships.find((m) => m.resident_id === 'res-0019' && m.household_id === 'hh-0005')!;
    expect(membership.end_date).not.toBeNull();
    expect(membership.end_reason).toBe('Transferred out');
  });

  it('corrects a mistaken status as Administrator and keeps the history', async () => {
    const res = await call('tok-admin', 'POST', '/residents/res-0019/status-correction', { correctedStatus: 'active', reason: 'Wrong resident' });
    expect(res.status).toBe(200);
    expect(fake.tables.resident_status_history.filter((h) => h.resident_id === 'res-0019' && h.is_correction === true)).toHaveLength(1);
  });

  it('creates households with a name and rejects a duplicate number', async () => {
    const hh = { householdNumber: 'HH-9100', householdName: 'Base Household', purok: 'Purok Narra', address: '9 Cloud St.', residencyType: 'Owned', yearsOfResidency: 2 };
    const created = await call('tok-staff', 'POST', '/households', hh);
    expect(created.status).toBe(201);
    expect(row('households', created.body.id)).toMatchObject({ household_number: 'HH-9100', household_name: 'Base Household', years_of_residency: 2 });
    expect((await call('tok-staff', 'POST', '/households', hh)).status).toBe(409);
  });

  it('records a disaster with its affected households in the link table', async () => {
    const d = await call('tok-staff', 'POST', '/disasters', { name: 'Test flood', type: 'Flood', dateOccurred: '2026-11-30', description: '', affectedHouseholdIds: ['hh-0001', 'hh-0003'] });
    expect(d.status).toBe(201);
    expect(d.body).toMatchObject({ affectedHouseholdCount: 2, affectedResidentCount: 8 });
    expect(fake.tables.disaster_affected_households.filter((l) => l.disaster_id === d.body.id)).toHaveLength(2);
    const edited = await call('tok-staff', 'PUT', `/disasters/${d.body.id}`, { name: 'Test flood', type: 'Flood', dateOccurred: '2026-11-30', description: '', affectedHouseholdIds: ['hh-0001'] });
    expect(edited.body.affectedHouseholdCount).toBe(1);
    expect(fake.tables.disaster_affected_households.filter((l) => l.disaster_id === d.body.id)).toEqual([{ disaster_id: d.body.id, household_id: 'hh-0001' }]);
  });

  it('keeps health and pregnancy records to the health role', async () => {
    expect((await call('tok-admin', 'GET', '/pregnancies')).status).toBe(403);
    expect((await call('tok-staff', 'GET', '/health-assessments')).status).toBe(403);
    expect((await call('tok-health', 'GET', '/pregnancies')).body.length).toBe(seed.pregnancies.length);
    const dash = (await call('tok-health', 'GET', '/dashboard')).body;
    expect(dash.pregnantResidents).toBe(3);
    expect((await call('tok-admin', 'GET', '/dashboard')).body.pregnantResidents).toBeNull();
  });

  it('records a health assessment as Health Personnel', async () => {
    const a = await call('tok-health', 'POST', '/health-assessments', { residentId: 'res-0002', assessmentDate: '2026-12-01', bloodPressure: '120/80', heightCm: 150.5 });
    expect(a.status).toBe(201);
    expect(row('health_assessments', a.body.id)).toMatchObject({ resident_id: 'res-0002', blood_pressure: '120/80', height_cm: 150.5, assessed_by: 'health@barangay.test' });
    expect(fake.tables.activity_log.find((x) => x.entity_id === a.body.id)).toMatchObject({ sensitive: true });
  });

  it('imports CSV files into the Supabase tables as Administrator (OI-18)', async () => {
    const csv = {
      householdsCsv: 'Household ID,Household Name,Purok,Household Head,Number of Members\nHH-9201,Cloud Household,Purok Narra,Ana Reyes Cloud,2\n',
      residentsCsv:
        'Resident ID,First Name,Middle Name,Last Name,Sex,Age,Household ID,Household Name,Purok,Relationship to Household Head,Status\n' +
        'RES-92001,Ana,Reyes,Cloud,Female,40,HH-9201,Cloud Household,Purok Narra,Household Head,Active\n' +
        'RES-92002,Ben,Reyes,Cloud,Male,12,HH-9201,Cloud Household,Purok Narra,Son,Active\n',
    };
    expect((await call('tok-staff', 'POST', '/imports/csv', csv)).status).toBe(403);
    const res = await call('tok-admin', 'POST', '/imports/csv', csv);
    expect(res.body).toMatchObject({ ok: true, added: { residents: 2, households: 1 }, verified: true });
    expect(row('households', 'HH-9201')).toMatchObject({ household_number: 'HH-9201', purok: 'Purok Narra' });
    expect(row('residents', 'RES-92002')).toMatchObject({ household_id: 'HH-9201', status: 'active' });
    expect(fake.tables.household_memberships.filter((m) => m.household_id === 'HH-9201')).toHaveLength(2);
    expect(fake.tables.resident_status_history.find((h) => h.resident_id === 'RES-92001')).toMatchObject({ recorded_by: 'admin@barangay.test' });
    expect((await call('tok-admin', 'POST', '/imports/csv', csv)).body).toMatchObject({ added: { residents: 0, households: 0 }, skippedExisting: { residents: 2, households: 1 } });
  });

  it('never touches the local JSON store when Supabase is configured', () => {
    expect(existsSync(process.env.IRIMS_DATA_FILE!)).toBe(false);
  });
});
