import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { LocalDatabase } from '../../server/src/shared/types';
import { buildImport, HOUSEHOLDS_FILE, ImportError, RESIDENTS_FILE } from '../../server/src/tools/import-csv';
import { startTestServer } from './test-server';

// Admin CSV import page API (OI-18), using the fictional 4,000 / 800 CSV files from database/imports
// on an empty store. No real personal data.
const dir = join(__dirname, '../../database/imports');
const files = {
  residentsCsv: readFileSync(join(dir, RESIDENTS_FILE), 'utf8'),
  householdsCsv: readFileSync(join(dir, HOUSEHOLDS_FILE), 'utf8'),
  residentsFileName: RESIDENTS_FILE,
  householdsFileName: HOUSEHOLDS_FILE,
};

const seed = JSON.parse(readFileSync(join(__dirname, '../../database/seeds/sample-data.json'), 'utf8')) as LocalDatabase;
const empty = { ...seed, residents: [], statusHistory: [], households: [], householdMemberships: [], disasters: [], healthAssessments: [], pregnancies: [], prenatalVisits: [], activities: [] };

let t: Awaited<ReturnType<typeof startTestServer>>;
beforeAll(async () => {
  t = await startTestServer(empty);
});
afterAll(() => t.close());

const totals = async () => ({
  residents: (await t.call('admin', 'GET', '/residents?page=1')).body.total,
  households: (await t.call('admin', 'GET', '/dashboard')).body.households,
});

describe('CSV import page API', () => {
  it('is refused to Barangay Staff and Health Personnel', async () => {
    for (const role of ['personnel', 'health']) {
      expect((await t.call(role, 'POST', '/imports/csv/preview', files)).status).toBe(403);
      expect((await t.call(role, 'POST', '/imports/csv', files)).status).toBe(403);
    }
  });

  it('requires both files', async () => {
    const res = await t.call('admin', 'POST', '/imports/csv/preview', { ...files, householdsCsv: '' });
    expect(res.status).toBe(400);
  });

  it('checks the files and writes nothing', async () => {
    const before = await totals();
    const res = await t.call('admin', 'POST', '/imports/csv/preview', files);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, csv: { residents: 4000, households: 800 }, added: { residents: 4000, households: 800 } });
    expect(await totals()).toEqual(before);
  });

  it('rejects files with a problem and writes nothing', async () => {
    const before = await totals();
    const lines = files.residentsCsv.trim().split(/\r?\n/);
    const broken = [...lines, lines[1]].join('\n'); // repeats the first resident
    for (const path of ['/imports/csv/preview', '/imports/csv']) {
      const res = await t.call('admin', 'POST', path, { ...files, residentsCsv: broken });
      expect(res.body.ok).toBe(false);
      expect(res.body.problems.join(' ')).toMatch(/duplicate Resident ID RES-00001/);
    }
    expect(await totals()).toEqual(before);
  });

  it('imports every record, verifies them and records who imported', async () => {
    const res = await t.call('admin', 'POST', '/imports/csv', files);
    expect(res.body).toMatchObject({ ok: true, added: { residents: 4000, households: 800 }, verified: true, missing: [], totals: { residents: 4000, households: 800 } });
    expect(await totals()).toEqual({ residents: 4000, households: 800 });
    const r = (await t.call('admin', 'GET', '/residents/RES-00001')).body;
    expect(r).toMatchObject({ householdId: 'HH-0001', relationshipToHead: 'Head' });
    expect(r.statusHistory[0]).toMatchObject({ recordedBy: 'admin@demo.irims.local' });
    expect(r.statusHistory[0].reason).toContain(RESIDENTS_FILE);
  });

  it('skips records already stored when the same files are imported again', async () => {
    const res = await t.call('admin', 'POST', '/imports/csv', files);
    expect(res.body).toMatchObject({ ok: true, added: { residents: 0, households: 0 }, skippedExisting: { residents: 4000, households: 800 }, verified: true });
    expect(await totals()).toEqual({ residents: 4000, households: 800 });
  });
});

describe('CSV import next to existing records', () => {
  it('refuses a household number that another stored household already uses', () => {
    // The 32-resident sample uses HH-0001 to HH-0008 under different IDs (hh-0001 …).
    expect(() => buildImport(seed, files.residentsCsv, files.householdsCsv)).toThrow(ImportError);
    try {
      buildImport(seed, files.residentsCsv, files.householdsCsv);
    } catch (e) {
      expect((e as ImportError).problems).toContain('HH-0001: household number HH-0001 is already used by another household (hh-0001)');
    }
  });
});
