import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fromRow, supabaseCollection, supabaseDisasterCollection, toColumn, toRow } from '../../server/src/data-access/supabase-store';
import type { LocalDatabase } from '../../server/src/shared/types';
import { buildImport, HOUSEHOLDS_FILE, RESIDENTS_FILE } from '../../server/src/tools/import-csv';
import { createFakeSupabase } from '../integration/fake-supabase';

// The migrations that were applied to the IRIMS Supabase project are the source of truth for column names.
const root = join(__dirname, '../..');
const schema = readFileSync(join(root, 'database/migrations/0001_initial_schema.sql'), 'utf8');
const columns = new Map<string, { all: Set<string>; required: Set<string> }>();
for (const [, table, body] of schema.matchAll(/create table public\.(\w+) \(([\s\S]*?)\n\);/g)) {
  const all = new Set<string>();
  const required = new Set<string>();
  for (const line of body.split('\n')) {
    const m = line.match(/^\s+([a-z_0-9]+)\s+(text|integer|boolean|date|timestamptz|numeric)/);
    if (!m || ['check', 'primary'].includes(m[1])) continue;
    all.add(m[1]);
    if (/not null/.test(line) && !/default|primary key/.test(line)) required.add(m[1]);
  }
  columns.set(table, { all, required });
}

const TABLES: Record<Exclude<keyof LocalDatabase, 'version' | 'sessions'>, string> = {
  residents: 'residents',
  statusHistory: 'resident_status_history',
  households: 'households',
  householdMemberships: 'household_memberships',
  disasters: 'disasters',
  healthAssessments: 'health_assessments',
  pregnancies: 'pregnancies',
  prenatalVisits: 'prenatal_visits',
  activities: 'activity_log',
};

const seed = JSON.parse(readFileSync(join(root, 'database/seeds/sample-data.json'), 'utf8')) as LocalDatabase;
const imported = buildImport(
  seed,
  readFileSync(join(root, 'database/imports', RESIDENTS_FILE), 'utf8'),
  readFileSync(join(root, 'database/imports', HOUSEHOLDS_FILE), 'utf8'),
  { replace: true },
).db;

describe('field ↔ column mapping matches the applied migration', () => {
  for (const [key, table] of Object.entries(TABLES) as [keyof typeof TABLES, string][]) {
    it(`${key} → ${table}`, () => {
      const cols = columns.get(table)!;
      expect(cols, `table ${table} in 0001_initial_schema.sql`).toBeDefined();
      const records = [...(seed[key] as object[]), ...(imported[key] as object[])];
      const fields = new Set(records.flatMap((r) => Object.keys(r)));
      if (key === 'statusHistory') fields.add('isCorrection');
      fields.delete('affectedHouseholdIds'); // stored in disaster_affected_households
      for (const f of fields) expect(cols.all, `${key}.${f} → ${table}.${toColumn(f)}`).toContain(toColumn(f));
      // Every NOT NULL column without a default is always supplied by the app.
      for (const c of cols.required) expect([...fields].map(toColumn), `${table}.${c} is required`).toContain(c);
      // Round trip keeps every record unchanged.
      for (const r of records.slice(0, 50)) {
        const { affectedHouseholdIds: _ids, ...rest } = r as { affectedHouseholdIds?: string[] };
        expect(fromRow(toRow(rest))).toEqual(JSON.parse(JSON.stringify(rest)));
      }
    });
  }

  it('maps the field the simple rule gets wrong', () => {
    expect(toColumn('is4psMember')).toBe('is_4ps_member');
    expect(fromRow({ is_4ps_member: true })).toEqual({ is4psMember: true });
  });
});

describe('Supabase repositories', () => {
  it('reads more than 1,000 rows by paging (Supabase returns at most 1,000 per request)', async () => {
    const rows = imported.residents.map(toRow);
    const fake = createFakeSupabase({ residents: rows }, {});
    const list = await supabaseCollection<'residents'>('residents', () => fake.client).list();
    expect(list).toHaveLength(4000);
    expect(new Set(list.map((r) => r.id)).size).toBe(4000);
    expect(list.find((r) => r.id === 'RES-00001')).toEqual(imported.residents[0]);
    expect(fake.requests.filter((r) => r === 'select residents')).toHaveLength(4);
  });

  it('gets, inserts and updates single records, and turns duplicates into a 409', async () => {
    const fake = createFakeSupabase({ households: seed.households.map(toRow) }, {});
    const repo = supabaseCollection<'households'>('households', () => fake.client);
    expect(await repo.get('hh-0001')).toEqual(seed.households[0]);
    expect(await repo.get('missing')).toBeNull();
    const updated = await repo.update('hh-0001', { address: 'New address' });
    expect(updated.address).toBe('New address');
    expect(fake.tables.households.find((h) => h.id === 'hh-0001')!.address).toBe('New address');
    await expect(repo.insert(seed.households[1])).rejects.toMatchObject({ status: 409 });
    await expect(repo.update('missing', { address: 'x' })).rejects.toThrow(/not found/);
    await expect(repo.remove('hh-0001')).rejects.toThrow(/never deleted/);
  });

  it('keeps disaster households in the link table and only changes the difference', async () => {
    const fake = createFakeSupabase({}, {});
    const repo = supabaseDisasterCollection(() => fake.client);
    const d = { ...seed.disasters[0], id: 'dis-test', affectedHouseholdIds: ['hh-0001', 'hh-0002', 'hh-0002'] };
    await repo.insert(d);
    expect(fake.tables.disasters[0]).not.toHaveProperty('affected_household_ids');
    expect(fake.tables.disaster_affected_households).toEqual([
      { disaster_id: 'dis-test', household_id: 'hh-0001' },
      { disaster_id: 'dis-test', household_id: 'hh-0002' },
    ]);
    const changed = await repo.update('dis-test', { affectedHouseholdIds: ['hh-0002', 'hh-0003'], name: 'Renamed' });
    expect(changed).toMatchObject({ name: 'Renamed', affectedHouseholdIds: ['hh-0002', 'hh-0003'] });
    expect((await repo.list())[0].affectedHouseholdIds.sort()).toEqual(['hh-0002', 'hh-0003']);
  });
});
