/**
 * Bulk import of residents and households from CSV into the TEMPORARY local JSON store.
 *
 *   npm run import-csv                 # merge: adds records whose IDs are not in the store yet
 *   npm run import-csv -- --replace    # replace all records with the CSV dataset (sessions kept)
 *   npm run import-csv -- --dir <folder with the two CSV files>
 *
 * Safe to run again: records whose Resident ID / Household ID already exist are skipped, never
 * duplicated or overwritten. The current data file is backed up to .local-data/backups/ before any
 * write, and nothing is written if any row fails validation or an integrity check.
 * Stop the IRIMS server first — it keeps the data in memory and would overwrite the import.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { householdInputSchema } from '../modules/households/service.js';
import { residentInputSchema } from '../modules/residents/service.js';
import { RELATIONSHIPS, type HouseholdMembership, type LocalDatabase, type Resident, type ResidentStatus } from '../shared/types.js';
import { ageOn, optionalText, today } from '../shared/validation.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
export const RESIDENTS_FILE = 'IRIMS_4000_Fictional_Residents.csv';
export const HOUSEHOLDS_FILE = 'IRIMS_800_Fictional_Households.csv';
const RESIDENT_COLUMNS = ['Resident ID', 'First Name', 'Middle Name', 'Last Name', 'Sex', 'Age', 'Household ID', 'Household Name', 'Purok', 'Relationship to Household Head', 'Status'];
const HOUSEHOLD_COLUMNS = ['Household ID', 'Household Name', 'Purok', 'Household Head', 'Number of Members'];
const IMPORTED_BY = 'csv-import';

const STATUS: Record<string, ResidentStatus> = { active: 'active', deceased: 'deceased', transferred: 'transferred-out', 'transferred out': 'transferred-out' };
const RELATIONSHIP: Record<string, string> = {
  'household head': 'Head',
  ...Object.fromEntries(RELATIONSHIPS.map((r) => [r.toLowerCase(), r])),
};

export class ImportError extends Error {
  constructor(public problems: string[]) {
    super(`Import stopped — ${problems.length} problem(s) found. Nothing was written.`);
  }
}

/** Minimal RFC 4180 parser (quoted fields, "" escapes, CRLF/LF, BOM). Returns rows keyed by header. */
export function parseCsv(text: string, expected: string[], file: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const src = text.replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') (field += '"'), i++;
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') row.push(field), (field = '');
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(field), rows.push(row), (row = []), (field = '');
    } else field += c;
  }
  if (field || row.length) row.push(field), rows.push(row);
  const [header, ...data] = rows.filter((r) => r.some((v) => v.trim() !== ''));
  const missing = expected.filter((c) => !header?.map((h) => h.trim()).includes(c));
  if (missing.length) throw new ImportError([`${file}: missing column(s): ${missing.join(', ')}`]);
  return data.map((r) => Object.fromEntries(header.map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
}

/**
 * The CSV has an age but no birthdate, while IRIMS stores a birthdate (FR-001). Uses 1 July of the
 * birth year so the age shown in IRIMS equals the CSV age on the import date. Recorded as an estimate
 * in the status history so it is never mistaken for a confirmed birthdate.
 */
export function estimatedBirthDate(age: number, on = today()) {
  const year = Number(on.slice(0, 4)) - age - (on.slice(5) < '07-01' ? 1 : 0);
  return `${year}-07-01`;
}

export interface ImportReport {
  mode: 'merge' | 'replace';
  csv: { residents: number; households: number };
  added: { residents: number; households: number };
  skippedExisting: { residents: number; households: number };
  dropped: Record<string, number>; // replace mode: records removed from the store (kept in the backup)
  warnings: string[];
}

/** Builds the new database from the CSV rows. Pure: throws ImportError and changes nothing on any problem. */
export function buildImport(
  current: LocalDatabase,
  residentsCsv: string,
  householdsCsv: string,
  { replace = false, on = today(), now = new Date().toISOString(), residentsFile = RESIDENTS_FILE, householdsFile = HOUSEHOLDS_FILE, by = IMPORTED_BY } = {},
): { db: LocalDatabase; report: ImportReport } {
  const problems: string[] = [];
  const warnings: string[] = [];
  const R = parseCsv(residentsCsv, RESIDENT_COLUMNS, residentsFile);
  const H = parseCsv(householdsCsv, HOUSEHOLD_COLUMNS, householdsFile);

  // ---- integrity of the files themselves ----
  const dupes = (ids: string[]) => [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
  const hIds = H.map((h) => h['Household ID']);
  const rIds = R.map((r) => r['Resident ID']);
  for (const id of dupes(hIds)) problems.push(`${householdsFile}: duplicate Household ID ${id}`);
  for (const id of dupes(rIds)) problems.push(`${residentsFile}: duplicate Resident ID ${id}`);
  if (hIds.some((id) => !id)) problems.push(`${householdsFile}: a row has no Household ID`);
  if (rIds.some((id) => !id)) problems.push(`${residentsFile}: a row has no Resident ID`);

  const csvHouseholds = new Map(H.map((h) => [h['Household ID'], h]));
  const members = new Map<string, Record<string, string>[]>();
  for (const r of R) {
    const hid = r['Household ID'];
    if (!hid) continue;
    if (!csvHouseholds.has(hid) && !(current.households.some((h) => h.id === hid) && !replace)) {
      problems.push(`${r['Resident ID']}: Household ID ${hid} does not exist`);
    }
    members.set(hid, [...(members.get(hid) ?? []), r]);
  }
  for (const h of H) {
    const list = members.get(h['Household ID']) ?? [];
    const expected = Number(h['Number of Members']);
    if (list.length !== expected) problems.push(`${h['Household ID']}: Number of Members is ${h['Number of Members']} but ${list.length} residents list this household`);
    const heads = list.filter((r) => RELATIONSHIP[r['Relationship to Household Head'].toLowerCase()] === 'Head');
    if (heads.length > 1) problems.push(`${h['Household ID']}: ${heads.length} residents are marked Household Head (only one is allowed)`);
    const head = heads[0];
    const headName = head && [head['First Name'], head['Middle Name'], head['Last Name']].filter(Boolean).join(' ');
    if (head && headName !== h['Household Head']) warnings.push(`head-name|${h['Household ID']}: households file says "${h['Household Head']}", residents file marks ${head['Resident ID']} ${headName} as head`);
    if (head && STATUS[head.Status.toLowerCase()] !== 'active') warnings.push(`inactive-head|${h['Household ID']}: the household head ${head['Resident ID']} is ${head.Status.toLowerCase()}, so IRIMS shows no current head`);
    for (const r of list) {
      if (r['Household Name'] && r['Household Name'] !== h['Household Name']) warnings.push(`hh-name|${r['Resident ID']}: household name "${r['Household Name']}" differs from ${h['Household ID']} "${h['Household Name']}"`);
    }
  }

  // ---- map + validate rows with the same rules the app uses ----
  const householdSchema = householdInputSchema.extend({ address: optionalText('Address', 200) }); // the CSV has no address
  const existingH = new Map((replace ? [] : current.households).map((h) => [h.id, h]));
  const existingR = new Map((replace ? [] : current.residents).map((r) => [r.id, r]));
  const takenNumbers = new Map([...existingH.values()].map((h) => [h.householdNumber.toLowerCase(), h.id]));
  const db: LocalDatabase = replace
    ? { ...current, residents: [], statusHistory: [], households: [], householdMemberships: [], disasters: [], healthAssessments: [], pregnancies: [], prenatalVisits: [], activities: [] }
    : structuredClone(current);
  const report: ImportReport = {
    mode: replace ? 'replace' : 'merge',
    csv: { residents: R.length, households: H.length },
    added: { residents: 0, households: 0 },
    skippedExisting: { residents: 0, households: 0 },
    dropped: replace
      ? Object.fromEntries((['residents', 'households', 'statusHistory', 'householdMemberships', 'disasters', 'healthAssessments', 'pregnancies', 'prenatalVisits', 'activities'] as const).map((k) => [k, current[k].length]))
      : {},
    warnings: [],
  };

  for (const h of H) {
    const id = h['Household ID'];
    if (existingH.has(id)) {
      report.skippedExisting.households++;
      continue;
    }
    const owner = takenNumbers.get(id.toLowerCase());
    if (owner && owner !== id) {
      problems.push(`${id}: household number ${id} is already used by another household (${owner})`);
      continue;
    }
    const parsed = householdSchema.safeParse({ householdNumber: id, householdName: h['Household Name'], purok: h.Purok, address: '', residencyType: '', yearsOfResidency: null });
    if (!parsed.success) {
      problems.push(`${id}: ${parsed.error.issues.map((i) => i.message).join('; ')}`);
      continue;
    }
    db.households.push({ id, ...parsed.data, createdAt: now, updatedAt: now });
    takenNumbers.set(id.toLowerCase(), id);
    report.added.households++;
  }

  // The app's duplicate rule (FR-016: first + last name + birthdate) is applied against residents already in
  // the store. Inside the CSV, Resident ID is the key: birthdates are estimates, so two different people with
  // the same first/last name and age would collide — those pairs are reported as warnings instead.
  const key = (first: string, last: string, birth: string) => `${first}|${last}|${birth}`.toLowerCase();
  const sameName = new Map((replace ? [] : current.residents).map((r) => [key(r.firstName, r.lastName, r.birthDate), r.id]));
  const sameNameInCsv = new Map<string, string>();
  for (const r of R) {
    const id = r['Resident ID'];
    if (existingR.has(id)) {
      report.skippedExisting.residents++;
      continue;
    }
    const age = Number(r.Age);
    const status = STATUS[r.Status.toLowerCase()];
    const relationship = RELATIONSHIP[r['Relationship to Household Head'].toLowerCase()];
    const validAge = r.Age !== '' && Number.isInteger(age) && age >= 0 && age <= 130;
    const rowProblems = [
      !validAge && `Age "${r.Age}" is not a whole number of years`,
      !status && `Status "${r.Status}" is not Active, Deceased or Transferred`,
      r['Household ID'] && !relationship && `Relationship "${r['Relationship to Household Head']}" is not recognised`,
    ].filter(Boolean);
    const birthDate = validAge ? estimatedBirthDate(age, on) : '';
    const parsed = residentInputSchema.safeParse({ firstName: r['First Name'], middleName: r['Middle Name'], lastName: r['Last Name'], sex: r.Sex.toLowerCase(), birthDate, purok: r.Purok });
    if (!parsed.success) rowProblems.push(...parsed.error.issues.filter((i) => validAge || i.path[0] !== 'birthDate').map((i) => i.message));
    else if (ageOn(birthDate, on) !== age) rowProblems.push(`estimated birthdate ${birthDate} does not give age ${age}`);
    const twinKey = parsed.success ? key(parsed.data.firstName, parsed.data.lastName, birthDate) : '';
    if (sameName.has(twinKey)) rowProblems.push(`same name and birthdate as existing resident ${sameName.get(twinKey)}`);
    if (sameNameInCsv.has(twinKey)) warnings.push(`same-name-age|${id} and ${sameNameInCsv.get(twinKey)}: same first and last name and age (different middle name)`);
    if (rowProblems.length || !parsed.success) {
      problems.push(`${id}: ${rowProblems.join('; ')}`);
      continue;
    }

    const householdId = r['Household ID'] || null;
    if (householdId && relationship === 'Head' && status === 'active') {
      const head = db.residents.find((x) => x.householdId === householdId && x.relationshipToHead === 'Head' && x.status === 'active');
      if (head) problems.push(`${id}: ${householdId} already has an active household head (${head.id})`);
    }
    const resident: Resident = {
      id,
      ...parsed.data,
      status,
      householdId,
      relationshipToHead: householdId ? relationship : null,
      createdAt: now,
      updatedAt: now,
    };
    if (relationship && ((resident.sex === 'male' && relationship === 'Daughter') || (resident.sex === 'female' && relationship === 'Son'))) {
      warnings.push(`sex-relationship|${id}: ${r.Sex} resident listed as ${relationship}`);
    }
    db.residents.push(resident);
    sameNameInCsv.set(twinKey, id);
    db.statusHistory.push({
      id: `sh-${id}`,
      residentId: id,
      fromStatus: null,
      toStatus: status,
      effectiveDate: on,
      reason: `Imported from ${residentsFile} (status: ${r.Status}; birthdate estimated from age ${age})`,
      recordedBy: by,
      recordedAt: now,
    });
    if (householdId) {
      const membership: HouseholdMembership = { id: `hm-${id}`, residentId: id, householdId, familyPosition: relationship, startDate: on, endDate: null, endReason: '' };
      db.householdMemberships.push(membership);
    }
    report.added.residents++;
  }

  if (problems.length) throw new ImportError(problems);
  if (report.added.residents + report.added.households > 0) {
    db.activities.push({
      id: `act-import-${now}`,
      at: now,
      userEmail: by,
      action: 'Imported residents and households from CSV',
      entityType: 'household',
      entityId: 'import',
      summary: `${report.added.residents} residents, ${report.added.households} households`,
      sensitive: false,
    });
  }
  report.warnings = warnings;
  return { db, report };
}

/** Checks the written store: unique IDs, valid household links, member counts equal to the CSV. */
export function verifyImport(db: LocalDatabase, householdsCsv: string, residentsCsv: string) {
  const problems: string[] = [];
  const H = parseCsv(householdsCsv, HOUSEHOLD_COLUMNS, HOUSEHOLDS_FILE);
  const R = parseCsv(residentsCsv, RESIDENT_COLUMNS, RESIDENTS_FILE);
  const count = (ids: string[]) => ids.reduce((m, id) => m.set(id, (m.get(id) ?? 0) + 1), new Map<string, number>());
  const rCount = count(db.residents.map((r) => r.id));
  const hCount = count(db.households.map((h) => h.id));
  for (const [id, n] of [...rCount, ...hCount]) if (n > 1) problems.push(`duplicate ID ${id} (${n}×)`);
  for (const r of R) if (!rCount.has(r['Resident ID'])) problems.push(`resident ${r['Resident ID']} missing`);
  for (const h of H) if (!hCount.has(h['Household ID'])) problems.push(`household ${h['Household ID']} missing`);
  for (const r of db.residents) if (r.householdId && !hCount.has(r.householdId)) problems.push(`resident ${r.id} links to missing household ${r.householdId}`);
  const byHousehold = count(db.residents.filter((r) => r.householdId).map((r) => r.householdId!));
  for (const h of H) {
    if ((byHousehold.get(h['Household ID']) ?? 0) !== Number(h['Number of Members'])) problems.push(`${h['Household ID']}: ${byHousehold.get(h['Household ID']) ?? 0} members, CSV says ${h['Number of Members']}`);
  }
  const csvR = new Map(R.map((r) => [r['Resident ID'], r]));
  for (const r of db.residents) {
    const src = csvR.get(r.id);
    if (src && (r.householdId ?? '') !== src['Household ID']) problems.push(`resident ${r.id} is in ${r.householdId}, CSV says ${src['Household ID']}`);
  }
  return { residents: db.residents.length, households: db.households.length, problems };
}

/** Summarises warning keys ("kind|detail") into counts plus a few examples each. */
export function summariseWarnings(warnings: string[]) {
  const groups = new Map<string, string[]>();
  for (const w of warnings) {
    const [kind, detail] = w.split('|');
    groups.set(kind, [...(groups.get(kind) ?? []), detail]);
  }
  return [...groups].map(([kind, list]) => ({ kind, count: list.length, examples: list.slice(0, 3) }));
}

async function main() {
  const args = process.argv.slice(2);
  const replace = args.includes('--replace');
  const dirArg = args.indexOf('--dir');
  const dir = resolve(ROOT, dirArg >= 0 ? args[dirArg + 1] : 'database/imports');
  const dataFile = process.env.IRIMS_DATA_FILE ?? resolve(ROOT, '.local-data/irims-local.json');
  const port = Number(process.env.PORT ?? 4000);

  const running = await fetch(`http://localhost:${port}/api/health`, { signal: AbortSignal.timeout(1500) }).then(() => true, () => false);
  if (running && !process.env.IRIMS_DATA_FILE) {
    console.error(`The IRIMS server is running on port ${port}. Stop it first (it would overwrite the import), then run this again.`);
    process.exit(1);
  }

  const residentsCsv = readFileSync(join(dir, RESIDENTS_FILE), 'utf8');
  const householdsCsv = readFileSync(join(dir, HOUSEHOLDS_FILE), 'utf8');
  const base = existsSync(dataFile) ? dataFile : resolve(ROOT, 'database/seeds/sample-data.json');
  const current = JSON.parse(readFileSync(base, 'utf8')) as LocalDatabase;

  let result;
  try {
    result = buildImport(current, residentsCsv, householdsCsv, { replace });
  } catch (e) {
    if (!(e instanceof ImportError)) throw e;
    console.error(e.message);
    for (const p of e.problems.slice(0, 25)) console.error(`  - ${p}`);
    if (e.problems.length > 25) console.error(`  … and ${e.problems.length - 25} more`);
    process.exit(1);
  }
  const { db, report } = result;

  // Back up before writing (the backups folder is gitignored with the rest of .local-data).
  const writing = report.added.residents + report.added.households > 0 || replace;
  mkdirSync(dirname(dataFile), { recursive: true });
  let backup = writing ? '(no existing data file — the store was still the sample seed)' : '(not needed — nothing new to import, the data file was not changed)';
  if (writing && existsSync(dataFile)) {
    const stamp = new Date().toLocaleString('sv').replace(/[-:]/g, '').replace(' ', '-'); // local time, e.g. 20261203-172439
    backup = join(dirname(dataFile), 'backups', `${basename(dataFile, '.json')}-${stamp}.json`);
    mkdirSync(dirname(backup), { recursive: true });
    copyFileSync(dataFile, backup);
  }
  if (writing) {
    writeFileSync(`${dataFile}.tmp`, JSON.stringify(db, null, 2));
    renameSync(`${dataFile}.tmp`, dataFile);
  }

  const verified = verifyImport(JSON.parse(readFileSync(dataFile, 'utf8')), householdsCsv, residentsCsv);
  console.log(JSON.stringify({ dataFile, backup, ...report, warnings: summariseWarnings(report.warnings), verification: verified }, null, 2));
  if (verified.problems.length) process.exit(2);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
