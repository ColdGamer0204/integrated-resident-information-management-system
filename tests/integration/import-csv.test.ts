import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildImport, estimatedBirthDate, HOUSEHOLDS_FILE, ImportError, RESIDENTS_FILE, verifyImport } from '../../server/src/tools/import-csv';
import type { LocalDatabase } from '../../server/src/shared/types';
import { ageOn } from '../../server/src/shared/validation';
import { startTestServer } from './test-server';

// Large fictional dataset: 4,000 residents / 800 households (database/imports). No real personal data.
const dir = join(__dirname, '../../database/imports');
const residentsCsv = readFileSync(join(dir, RESIDENTS_FILE), 'utf8');
const householdsCsv = readFileSync(join(dir, HOUSEHOLDS_FILE), 'utf8');
const seed = JSON.parse(readFileSync(join(__dirname, '../../database/seeds/sample-data.json'), 'utf8')) as LocalDatabase;
const csvRows = (text: string) => text.trim().split(/\r?\n/).slice(1).map((l) => l.split(','));

const imported = buildImport(seed, residentsCsv, householdsCsv, { replace: true });
let t: Awaited<ReturnType<typeof startTestServer>>;
beforeAll(async () => {
  t = await startTestServer(imported.db);
});
afterAll(() => t.close());

describe('CSV import — data integrity', () => {
  it('imports exactly 4,000 residents and 800 households with their original IDs', () => {
    expect(imported.report.added).toEqual({ residents: 4000, households: 800 });
    expect(imported.db.residents).toHaveLength(4000);
    expect(imported.db.households).toHaveLength(800);
    expect(imported.db.residents.map((r) => r.id)).toEqual(csvRows(residentsCsv).map((r) => r[0]));
    expect(imported.db.households.map((h) => h.id)).toEqual(csvRows(householdsCsv).map((h) => h[0]));
  });

  it('has no duplicate IDs, no invalid household references and the CSV member counts', () => {
    expect(new Set(imported.db.residents.map((r) => r.id)).size).toBe(4000);
    expect(new Set(imported.db.households.map((h) => h.id)).size).toBe(800);
    expect(verifyImport(imported.db, householdsCsv, residentsCsv).problems).toEqual([]);
  });

  it('keeps household membership and relationships, with one membership record each', () => {
    const r = imported.db.residents.find((x) => x.id === 'RES-00001')!;
    expect(r).toMatchObject({ householdId: 'HH-0001', relationshipToHead: 'Head', status: 'active', purok: 'Purok Narra' });
    expect(imported.db.householdMemberships).toHaveLength(4000);
    expect(imported.db.householdMemberships.every((m) => m.endDate === null)).toBe(true);
  });

  it('maps statuses and records the import (with the estimated birthdate) in the status history', () => {
    const count = (s: string) => imported.db.residents.filter((r) => r.status === s).length;
    expect([count('active'), count('deceased'), count('transferred-out')]).toEqual([3845, 75, 80]);
    expect(imported.db.statusHistory).toHaveLength(4000);
    expect(imported.db.statusHistory[0].reason).toMatch(/Imported from .*estimated from age 31/);
  });

  it('estimates birthdates that give the CSV age on the import date', () => {
    for (const on of ['2026-12-04', '2026-03-15', '2026-07-01', '2026-06-30']) {
      for (const age of [0, 1, 31, 68]) expect(ageOn(estimatedBirthDate(age, on), on)).toBe(age);
    }
  });

  it('reports the data-quality issues it found instead of silently changing the data', () => {
    const kinds = Object.fromEntries(['head-name', 'inactive-head', 'sex-relationship', 'same-name-age'].map((k) => [k, imported.report.warnings.filter((w) => w.startsWith(`${k}|`)).length]));
    expect(kinds).toEqual({ 'head-name': 800, 'inactive-head': 21, 'sex-relationship': 1095, 'same-name-age': 18 });
  });
});

describe('CSV import — repeated imports and bad input', () => {
  it('adds nothing when the same files are imported again', () => {
    const again = buildImport(imported.db, residentsCsv, householdsCsv);
    expect(again.report.added).toEqual({ residents: 0, households: 0 });
    expect(again.report.skippedExisting).toEqual({ residents: 4000, households: 800 });
    expect(again.db.residents).toHaveLength(4000);
    expect(again.db.households).toHaveLength(800);
  });

  it('refuses to merge into data whose household numbers clash, and changes nothing', () => {
    expect(() => buildImport(seed, residentsCsv, householdsCsv)).toThrow(ImportError);
    try {
      buildImport(seed, residentsCsv, householdsCsv);
    } catch (e) {
      expect((e as ImportError).problems[0]).toMatch(/HH-0001: household number HH-0001 is already used/);
    }
    expect(seed.residents).toHaveLength(32);
  });

  it('rejects duplicate IDs, unknown households, wrong member counts and missing columns', () => {
    const lines = residentsCsv.trim().split(/\r?\n/);
    const problems = (res: string, hh = householdsCsv) => {
      try {
        buildImport(seed, res, hh, { replace: true });
        return [];
      } catch (e) {
        return (e as ImportError).problems;
      }
    };
    expect(problems([...lines, lines[1]].join('\n'))).toContain(`${RESIDENTS_FILE}: duplicate Resident ID RES-00001`);
    expect(problems([lines[0], lines[1].replace('HH-0001', 'HH-9999'), ...lines.slice(2)].join('\n'))).toContain('RES-00001: Household ID HH-9999 does not exist');
    expect(problems([lines[0], ...lines.slice(2)].join('\n'))).toContain('HH-0001: Number of Members is 5 but 4 residents list this household');
    expect(problems(lines.join('\n').replace('Resident ID', 'ID'))).toEqual([`${RESIDENTS_FILE}: missing column(s): Resident ID`]);
    expect(problems([lines[0], lines[1].replace(',Active', ',Missing'), ...lines.slice(2)].join('\n'))).toContain('RES-00001: Status "Missing" is not Active, Deceased or Transferred');
    expect(problems([lines[0], lines[1].replace(',31,', ',thirty,'), ...lines.slice(2)].join('\n'))).toContain('RES-00001: Age "thirty" is not a whole number of years');
  }, 30_000); // runs the 4,000-row importer several times; slow when other test files run alongside
});

describe('the system with 4,000 residents', () => {
  it('shows the right dashboard totals', async () => {
    const d = (await t.call('admin', 'GET', '/dashboard')).body;
    expect(d.residents).toMatchObject({ total: 4000, active: 3845, deceased: 75, transferred: 80, withoutHousehold: 0 });
    expect(d.households).toBe(800);
    // Analytics are real aggregates: each chart adds up to the active residents.
    const sum = (rows: { count: number }[]) => rows.reduce((n, r) => n + r.count, 0);
    expect(sum(d.analytics.byAgeGroup)).toBe(3845);
    expect(sum(d.analytics.byPurok)).toBe(3845);
    expect(d.analytics.byAgeGroup.map((g: { label: string }) => g.label)).toEqual(['0-5', '6-12', '13-17', '18-59', '60+']);
  });

  it('searches residents by first name, last name and Resident ID', async () => {
    const count = async (q: string) => (await t.call('personnel', 'GET', `/residents?q=${encodeURIComponent(q)}&page=1`)).body.total;
    expect(await count('Angelo')).toBe(42);
    expect(await count('Ocampo')).toBe(62);
    const byId = (await t.call('personnel', 'GET', '/residents?q=RES-00481&page=1')).body;
    expect(byId.total).toBe(1);
    expect(byId.items[0]).toMatchObject({ id: 'RES-00481', householdNumber: 'HH-0097' });
  });

  it('searches households by Household ID and household name', async () => {
    const byId = (await t.call('personnel', 'GET', '/households?q=HH-0001&page=1')).body;
    expect(byId.total).toBe(1);
    expect(byId.items[0]).toMatchObject({ id: 'HH-0001', householdName: 'Ocampo Household', memberCount: 5, headName: 'Angelo R. Ocampo' });
    expect((await t.call('personnel', 'GET', '/households?q=Ocampo%20Household&page=1')).body.total).toBe(11);
  });

  it('filters by resident status', async () => {
    for (const [status, n] of [['active', 3845], ['deceased', 75], ['transferred-out', 80]] as const) {
      expect((await t.call('admin', 'GET', `/residents?status=${status}&page=1`)).body.total).toBe(n);
    }
  });

  it('pages lists on the server and keeps the full list available without ?page', async () => {
    const p1 = (await t.call('admin', 'GET', '/residents?page=1&pageSize=50')).body;
    const p80 = (await t.call('admin', 'GET', '/residents?page=80&pageSize=50')).body;
    expect([p1.items.length, p1.total, p80.items.length, p80.page]).toEqual([50, 4000, 50, 80]);
    expect((await t.call('admin', 'GET', '/residents?page=999&pageSize=50')).body.page).toBe(80); // clamped to the last page
    expect((await t.call('admin', 'GET', '/residents?page=1&pageSize=100000')).body.items).toHaveLength(200); // capped
    const ids = new Set<string>();
    for (let page = 1; page <= 16; page++) for (const h of (await t.call('admin', 'GET', `/households?page=${page}&pageSize=50`)).body.items) ids.add(h.id);
    expect(ids.size).toBe(800); // every household appears exactly once across the pages
    expect((await t.call('admin', 'GET', '/residents')).body).toHaveLength(4000);
  });

  it('gives every household its correct member count', async () => {
    const all = (await t.call('admin', 'GET', '/households')).body as { memberCount: number }[];
    expect(all).toHaveLength(800);
    expect(all.every((h) => h.memberCount === 5)).toBe(true);
    expect(all.filter((h: { headName?: string | null }) => h.headName === null)).toHaveLength(21); // head deceased or transferred
  });

  it('shows resident details with the household assignment', async () => {
    const r = (await t.call('admin', 'GET', '/residents/RES-00046')).body;
    expect(r).toMatchObject({ status: 'deceased', householdId: 'HH-0010', relationshipToHead: 'Head', householdNumber: 'HH-0010' });
    expect(r.household.householdName).toBe('Navarro Household');
    expect(r.householdHistory).toHaveLength(1);
  });

  it('lets an imported household be edited once an address is entered (the CSV has none)', async () => {
    const body = { householdNumber: 'HH-0001', householdName: 'Ocampo Household', purok: 'Purok Narra', address: '', residencyType: '', yearsOfResidency: null };
    const noAddress = await t.call('personnel', 'PUT', '/households/HH-0001', body);
    expect(noAddress.status).toBe(400);
    expect(noAddress.body.fields.address).toMatch(/required/);
    const ok = await t.call('personnel', 'PUT', '/households/HH-0001', { ...body, address: '1 Sample St.' });
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ householdName: 'Ocampo Household', purok: 'Purok Narra', memberCount: 5 });
  });

  it('lists the active residents of a whole purok for a disaster', async () => {
    const hh = (await t.call('admin', 'GET', '/households?purok=Purok%20Apitong')).body.map((h: { id: string }) => h.id);
    const d = await t.call('personnel', 'POST', '/disasters', { name: 'Flood', type: 'Flood', dateOccurred: '2026-12-01', description: '', affectedHouseholdIds: hh });
    expect(d.status).toBe(201);
    expect(d.body.affectedHouseholdCount).toBe(120);
    expect(d.body.affectedResidentCount).toBe(575);
    expect(d.body.affectedResidents.every((r: { status: string }) => r.status === 'active')).toBe(true);
  });

  it('generates resident and household reports over the full dataset', async () => {
    const r = (await t.call('admin', 'GET', '/reports/residents?status=active')).body;
    expect(r.summary.total).toBe(3845);
    expect(r.rows).toHaveLength(3845);
    expect(r.summary.byPurok['Purok Apitong']).toBe(575);
    const h = (await t.call('admin', 'GET', '/reports/households')).body;
    expect(h.summary.total).toBe(800);
    expect(h.summary.activeMembers).toBe(3845);
  });

  it('answers list requests quickly enough for interactive use', async () => {
    const timed = async (path: string) => {
      const s = performance.now();
      expect((await t.call('admin', 'GET', path)).status).toBe(200);
      return performance.now() - s;
    };
    await timed('/residents?page=1'); // warm-up
    // Generous ceilings so slow CI machines don't flake; typical local times are 50–250 ms.
    expect(await timed('/residents?page=1&q=ocampo')).toBeLessThan(1500);
    expect(await timed('/households?page=1')).toBeLessThan(1500);
    expect(await timed('/dashboard')).toBeLessThan(2000);
  });
});
