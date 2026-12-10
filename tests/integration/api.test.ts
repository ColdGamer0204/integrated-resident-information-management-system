import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { reloadLocalStore } from '../../server/src/data-access/local-store';
import { startTestServer } from './test-server';

// Runs the real Express app against a throw-away copy of the fictional seed data (demo auth mode).
let t: Awaited<ReturnType<typeof startTestServer>>;
const call = (role: string | null, method: string, path: string, body?: unknown) => t.call(role, method, path, body);

const newResident = {
  firstName: 'Testino',
  middleName: 'Halimbawa',
  lastName: 'Sample',
  suffix: '',
  sex: 'female',
  birthDate: '1995-05-05',
  civilStatus: 'married',
  purok: 'Purok Narra',
  address: '1 Test St.',
  contactNumber: '09170000000',
  occupation: '',
  educationalAttainment: '',
  religion: '',
  isPwd: false,
  is4psMember: false,
};

beforeAll(async () => {
  t = await startTestServer();
});

afterAll(() => t.close());

describe('authentication and permissions (NFR-002, NFR-003, FR-015)', () => {
  it('rejects requests without a session', async () => {
    expect((await call(null, 'GET', '/residents')).status).toBe(401);
  });

  it('returns each demo role with its permissions', async () => {
    const me = await call('health', 'GET', '/auth/me');
    expect(me.body.role).toBe('health');
    expect(me.body.permissions).toContain('maternal-health:read');
  });

  it('blocks admin and staff from health and maternal records', async () => {
    for (const role of ['admin', 'personnel']) {
      expect((await call(role, 'GET', '/health-assessments')).status).toBe(403);
      expect((await call(role, 'GET', '/pregnancies')).status).toBe(403);
      expect((await call(role, 'GET', '/reports/maternal-health')).status).toBe(403);
    }
  });

  it('blocks health personnel from editing residents', async () => {
    expect((await call('health', 'POST', '/residents', newResident)).status).toBe(403);
  });

  it('hides the pregnancy count and health activity from non-health roles on the dashboard', async () => {
    const staff = await call('personnel', 'GET', '/dashboard');
    expect(staff.body.pregnantResidents).toBeNull();
    expect(staff.body.recentActivities.some((a: { sensitive: boolean }) => a.sensitive)).toBe(false);
    const health = await call('health', 'GET', '/dashboard');
    expect(health.body.pregnantResidents).toBe(3);
  });
});

describe('residents (FR-001, FR-002, FR-006)', () => {
  let id = '';

  it('validates required fields', async () => {
    const res = await call('personnel', 'POST', '/residents', { ...newResident, firstName: ' ', birthDate: '2999-01-01' });
    expect(res.status).toBe(400);
    expect(res.body.fields.firstName).toMatch(/required/);
    expect(res.body.fields.birthDate).toMatch(/future/);
  });

  it('registers, finds, and edits a resident', async () => {
    const created = await call('personnel', 'POST', '/residents', { ...newResident, registrationType: 'Transferred in' });
    expect(created.status).toBe(201);
    id = created.body.id;
    expect(created.body.status).toBe('active');
    expect(created.body.statusHistory[0].reason).toBe('Registered – Transferred in');

    const dup = await call('personnel', 'POST', '/residents', newResident);
    expect(dup.status).toBe(409);

    const found = await call('personnel', 'GET', '/residents?q=testino');
    expect(found.body.map((r: { id: string }) => r.id)).toContain(id);

    const edited = await call('personnel', 'PUT', `/residents/${id}`, { ...newResident, occupation: 'Teacher' });
    expect(edited.body.occupation).toBe('Teacher');
  });

  it('filters by status and unassigned household', async () => {
    const deceased = await call('admin', 'GET', '/residents?status=deceased');
    expect(deceased.body.length).toBe(2);
    const unassigned = await call('admin', 'GET', '/residents?household=none');
    expect(unassigned.body.every((r: { householdId: string | null }) => r.householdId === null)).toBe(true);
  });

  it('filters by education level and only accepts listed levels', async () => {
    const student = await call('personnel', 'POST', '/residents', { ...newResident, firstName: 'Iskolar', educationalAttainment: 'College level' });
    expect(student.status).toBe(201);
    const college = await call('admin', 'GET', '/residents?education=College%20level');
    expect(college.body.map((r: { id: string }) => r.id)).toEqual([student.body.id]);
    expect((await call('admin', 'GET', '/residents?education=High%20school%20level')).body).toEqual([]);
    const bad = await call('personnel', 'POST', '/residents', { ...newResident, educationalAttainment: 'Grade 10' });
    expect(bad.status).toBe(400);
  });

  it('records status changes as history without deleting the resident', async () => {
    const res = await call('personnel', 'POST', `/residents/${id}/status`, { status: 'transferred-out', effectiveDate: '2026-11-01', reason: 'Moved away' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('transferred-out');
    expect(res.body.statusHistory.map((h: { toStatus: string }) => h.toStatus)).toEqual(['transferred-out', 'active']);
    expect((await call('personnel', 'GET', `/residents/${id}`)).status).toBe(200);
  });

  it('has no delete endpoint for residents', async () => {
    expect((await call('admin', 'DELETE', `/residents/${id}`)).status).toBe(404);
  });
});

describe('households (FR-003, FR-004, FR-005)', () => {
  let hhId = '';
  let residentId = '';

  it('creates a household and rejects a duplicate number', async () => {
    const hh = { householdNumber: 'HH-9001', purok: 'Purok Narra', address: '5 Test Rd.', residencyType: 'Owned', yearsOfResidency: 3 };
    const created = await call('personnel', 'POST', '/households', hh);
    expect(created.status).toBe(201);
    hhId = created.body.id;
    expect((await call('personnel', 'POST', '/households', hh)).status).toBe(409);
  });

  it('adds a member, enforces one head, and removes the member without deleting the resident', async () => {
    const r = await call('personnel', 'POST', '/residents', { ...newResident, firstName: 'Member', birthDate: '1990-01-01' });
    residentId = r.body.id;

    const added = await call('personnel', 'POST', `/households/${hhId}/members`, { residentId, relationshipToHead: 'Head' });
    expect(added.body.members.map((m: { id: string }) => m.id)).toContain(residentId);
    expect(added.body.headName).toMatch(/Member/);

    const other = await call('personnel', 'POST', '/residents', { ...newResident, firstName: 'Second', birthDate: '1991-01-01' });
    const twoHeads = await call('personnel', 'POST', `/households/${hhId}/members`, { residentId: other.body.id, relationshipToHead: 'Head' });
    expect(twoHeads.status).toBe(409);

    const removed = await call('personnel', 'DELETE', `/households/${hhId}/members/${residentId}`);
    expect(removed.body.members.length).toBe(0);
    const resident = await call('personnel', 'GET', `/residents/${residentId}`);
    expect(resident.status).toBe(200);
    expect(resident.body.householdId).toBeNull();
    // LW7 HouseholdMembership: the ended membership is kept as history.
    expect(resident.body.householdHistory).toHaveLength(1);
    expect(resident.body.householdHistory[0].endDate).not.toBeNull();
  });

  it('ends the household membership when a resident transfers out and the user asks for it (LW4 FR-08)', async () => {
    const res = await call('personnel', 'POST', '/residents/res-0019/status', {
      status: 'transferred-out',
      effectiveDate: '2026-12-01',
      reason: 'Moved to the city',
      endHouseholdMembership: true,
    });
    expect(res.body.status).toBe('transferred-out');
    expect(res.body.householdId).toBeNull();
    expect(res.body.householdHistory[0]).toMatchObject({ householdId: 'hh-0005', endReason: 'Transferred out' });
  });
});

describe('disaster listing (FR-008)', () => {
  it('lists only active residents of affected households', async () => {
    const res = await call('personnel', 'POST', '/disasters', {
      name: 'Test flood',
      type: 'Flood',
      dateOccurred: '2026-11-30',
      description: '',
      affectedHouseholdIds: ['hh-0001', 'hh-0003'],
    });
    expect(res.status).toBe(201);
    // HH-0001: 5 members, 1 deceased → 4. HH-0003: 5 members, 1 transferred → 4.
    expect(res.body.affectedHouseholdCount).toBe(2);
    expect(res.body.affectedResidentCount).toBe(8);
    expect(res.body.affectedResidents.every((r: { status: string }) => r.status === 'active')).toBe(true);
  });

  it('blocks health personnel from disaster records', async () => {
    expect((await call('health', 'GET', '/disasters')).status).toBe(403);
  });
});

describe('health assessment (FR-011)', () => {
  it('records and updates an assessment with only the required fields', async () => {
    const created = await call('health', 'POST', '/health-assessments', { residentId: 'res-0002', assessmentDate: '2026-12-01' });
    expect(created.status).toBe(201);
    const updated = await call('health', 'PUT', `/health-assessments/${created.body.id}`, {
      residentId: 'res-0002',
      assessmentDate: '2026-12-01',
      bloodPressure: '120/80',
    });
    expect(updated.body.bloodPressure).toBe('120/80');
    const bad = await call('health', 'PUT', `/health-assessments/${created.body.id}`, { residentId: 'res-0002', assessmentDate: '2026-12-01', bloodPressure: 'high' });
    expect(bad.status).toBe(400);
  });
});

describe('maternal health (FR-009, FR-010)', () => {
  it('records a pregnancy, a check-up and a status change', async () => {
    expect((await call('health', 'POST', '/pregnancies', { residentId: 'res-0001' })).status).toBe(400); // male
    expect((await call('health', 'POST', '/pregnancies', { residentId: 'res-0015' })).status).toBe(409); // already ongoing

    const created = await call('health', 'POST', '/pregnancies', { residentId: 'res-0030', lmp: '2026-09-01', edd: '2027-06-08', gravida: 1, para: 0 });
    expect(created.status).toBe(201);
    const id = created.body.id;

    const visit = await call('health', 'POST', `/pregnancies/${id}/visits`, { visitDate: '2026-11-15', gestationWeeks: 10, nextVisitDate: '2026-12-15' });
    expect(visit.body.visitCount).toBe(1);
    expect(visit.body.nextVisitDate).toBe('2026-12-15');

    expect((await call('health', 'POST', `/pregnancies/${id}/status`, { status: 'delivered' })).status).toBe(400); // needs outcome date
    const done = await call('health', 'POST', `/pregnancies/${id}/status`, { status: 'delivered', outcomeDate: '2026-12-02' });
    expect(done.body.status).toBe('delivered');
  });

  it('flags overdue follow-ups in the sample data', async () => {
    const list = await call('health', 'GET', '/pregnancies?status=ongoing');
    expect(list.body.find((p: { id: string }) => p.id === 'preg-0003').followUpOverdue).toBe(true);
  });
});

describe('reports (FR-014) and persistence', () => {
  it('builds resident and household reports with summaries', async () => {
    const r = await call('admin', 'GET', '/reports/residents?status=active&purok=Purok%20Yakal');
    expect(r.body.rows.every((x: { purok: string; status: string }) => x.purok === 'Purok Yakal' && x.status === 'active')).toBe(true);
    expect(r.body.summary.total).toBe(r.body.rows.length);
    const h = await call('admin', 'GET', '/reports/households');
    expect(h.body.summary.total).toBeGreaterThanOrEqual(8);
  });

  it('counts residents in the year they were registered', async () => {
    const add = (firstName: string, registeredOn: string, registrationType = 'Existing resident') =>
      call('personnel', 'POST', '/residents', { ...newResident, firstName, registeredOn, registrationType });
    const first = await add('Yearone', '2023-03-01');
    expect(first.status).toBe(201);
    await add('Yeartwo', '2024-02-01', 'Transferred in');
    await add('Yearthree', '2024-06-01');
    await call('personnel', 'POST', `/residents/${first.body.id}/status`, { status: 'deceased', effectiveDate: '2024-05-01' });

    const { body } = await call('admin', 'GET', '/reports/yearly');
    const year = (y: number) => body.years.find((x: { year: number }) => x.year === y);
    expect(year(2023)).toMatchObject({ added: 1, deceased: 0, activeAtEnd: 1 });
    expect(year(2024)).toMatchObject({ added: 2, transferredIn: 1, existing: 1, deceased: 1, activeAtEnd: 2 });
    expect(year(2025)).toMatchObject({ added: 0, activeAtEnd: 2 });
    const dashboard = await call('admin', 'GET', '/dashboard');
    expect(body.years.at(-1).activeAtEnd).toBe(dashboard.body.residents.active);

    const only2024 = await call('admin', 'GET', '/reports/yearly?year=2024');
    expect(only2024.body.rows.map((r: { firstName: string }) => r.firstName)).toEqual(['Yearthree', 'Yeartwo']);
    expect(only2024.body.analysis[0]).toBe('2 residents were added in 2024, 1 more than 2023 (+100%).');

    // A corrected mistake no longer counts.
    await call('admin', 'POST', `/residents/${first.body.id}/status-correction`, { correctedStatus: 'active', reason: 'Wrong person' });
    const after = await call('admin', 'GET', '/reports/yearly');
    expect(after.body.years.find((x: { year: number }) => x.year === 2024)).toMatchObject({ deceased: 0, activeAtEnd: 3 });

    expect((await add('Tooearly', '1990-01-01')).body.fields.registeredOn).toMatch(/birthdate/);
    expect((await add('Future', '2999-01-01')).body.fields.registeredOn).toMatch(/future/);
  });

  it('keeps saved records after the data store is reloaded from disk', async () => {
    reloadLocalStore();
    const found = await call('admin', 'GET', '/residents?q=testino');
    expect(found.body.length).toBe(1);
    expect(found.body[0].status).toBe('transferred-out');
  });
});
