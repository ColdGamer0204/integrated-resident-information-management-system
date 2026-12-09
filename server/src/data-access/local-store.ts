import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { LocalDatabase } from '../shared/types.js';

/**
 * TEMPORARY local data store used until Supabase is connected.
 *
 * Records live in one JSON file on the server (`.local-data/irims-local.json`), seeded from
 * `database/seeds/sample-data.json` on first run. It survives browser refreshes and server restarts.
 * This is NOT production storage: no encryption at rest, no concurrent-writer safety, no backups.
 * Only the repositories in this folder may import it.
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const SEED_FILE = resolve(ROOT, 'database/seeds/sample-data.json');
const dataFile = () => process.env.IRIMS_DATA_FILE ?? resolve(ROOT, '.local-data/irims-local.json');

const EMPTY: LocalDatabase = {
  version: 1,
  residents: [],
  statusHistory: [],
  households: [],
  householdMemberships: [],
  disasters: [],
  healthAssessments: [],
  pregnancies: [],
  prenatalVisits: [],
  activities: [],
  sessions: [],
};

let db: LocalDatabase | null = null;

function getDb(): LocalDatabase {
  if (!db) {
    const file = dataFile();
    const fresh = !existsSync(file);
    db = { ...EMPTY, ...JSON.parse(readFileSync(fresh ? SEED_FILE : file, 'utf8')) };
    if (fresh) saveDb();
  }
  return db!;
}

function saveDb() {
  const file = dataFile();
  mkdirSync(dirname(file), { recursive: true });
  // Write-then-rename so a crash mid-write never leaves a half-written data file.
  writeFileSync(`${file}.tmp`, JSON.stringify(db, null, 2));
  renameSync(`${file}.tmp`, file);
}

/** Drops the in-memory copy so the next read reloads from disk (used by tests). */
export function reloadLocalStore() {
  db = null;
}

export type CollectionKey = Exclude<keyof LocalDatabase, 'version'>;
export type Row<K extends CollectionKey> = LocalDatabase[K][number];
/** The repository interface every store implements (local JSON now, Supabase when configured). */
export type Collection<K extends CollectionKey> = ReturnType<typeof localCollection<K>>;

/**
 * Basic CRUD over one collection. Async on purpose: the Supabase repositories that replace this
 * will be async, so module code does not change when the store does.
 */
export function localCollection<K extends CollectionKey>(key: K) {
  const rows = () => getDb()[key] as Row<K>[];
  return {
    async list(): Promise<Row<K>[]> {
      return structuredClone(rows());
    },
    async get(id: string): Promise<Row<K> | null> {
      const row = rows().find((r) => r.id === id);
      return row ? structuredClone(row) : null;
    },
    async insert(row: Row<K>): Promise<Row<K>> {
      rows().push(structuredClone(row));
      saveDb();
      return row;
    },
    /** Adds many rows with one save (bulk CSV import). */
    async insertMany(list: Row<K>[]): Promise<void> {
      rows().push(...structuredClone(list));
      saveDb();
    },
    async update(id: string, patch: Partial<Row<K>>): Promise<Row<K>> {
      const row = rows().find((r) => r.id === id);
      if (!row) throw new Error(`${key} ${id} not found`);
      Object.assign(row, structuredClone(patch));
      saveDb();
      return structuredClone(row);
    },
    /** Only used for demo sessions — resident and health records are never deleted. */
    async remove(id: string): Promise<void> {
      const list = rows();
      const i = list.findIndex((r) => r.id === id);
      if (i >= 0) {
        list.splice(i, 1);
        saveDb();
      }
    },
  };
}
