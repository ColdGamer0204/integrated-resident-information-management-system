import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js';
import { AppError } from '../shared/errors.js';
import type { Disaster } from '../shared/types.js';
import { localCollection, type Collection, type CollectionKey, type Row } from './local-store.js';
import { isSupabaseConfigured } from '../shared/config.js';
import { getSupabaseAdmin } from './supabase-client.js';

/**
 * Supabase-backed repositories with the same methods as the temporary local store, so module code
 * does not change (ARCHITECTURE.md). Tables come from database/migrations; the server uses the
 * service role, and the IRIMS server — not the database — decides what each role may see.
 */

type Db = () => SupabaseClient;

/** Supabase's API returns at most 1,000 rows per request, so lists are read in pages. */
const PAGE = 1000;

/** camelCase field ↔ snake_case column. Only names the simple rule gets wrong are listed. */
const SPECIAL: Record<string, string> = { is4psMember: 'is_4ps_member' };
const SPECIAL_BACK = Object.fromEntries(Object.entries(SPECIAL).map(([field, column]) => [column, field]));
export const toColumn = (field: string) => SPECIAL[field] ?? field.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
export const toField = (column: string) => SPECIAL_BACK[column] ?? column.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
export const toRow = (record: object) =>
  Object.fromEntries(Object.entries(record).filter(([, v]) => v !== undefined).map(([k, v]) => [toColumn(k), v]));
export const fromRow = <T>(row: Record<string, unknown>) => Object.fromEntries(Object.entries(row).map(([k, v]) => [toField(k), v])) as T;

/** Turns database errors into user-safe messages; constraint violations become 409s (FR-017). */
function check<T>(res: { data: T; error: PostgrestError | null }, action: string): T {
  if (!res.error) return res.data;
  const { code, message } = res.error;
  if (code === '23505') throw new AppError(409, 'This record conflicts with an existing record (duplicate).');
  if (code === '23503') throw new AppError(409, 'This record refers to a record that does not exist, or is still in use.');
  if (code === '23514') throw new AppError(400, 'A value is outside the allowed range. Please check the form.');
  if (code === 'P0001' && message.startsWith('IRIMS:')) throw new AppError(409, message.replace(/^IRIMS:\s*/, ''));
  throw new Error(`Supabase ${action} failed (${code}): ${message}`); // logged by errorHandler, never sent to the client
}

/** Reads every row of a table: the first page with a count, then the remaining pages in parallel. */
export async function selectAll(db: SupabaseClient, table: string, orderBy = 'id'): Promise<Record<string, unknown>[]> {
  const first = await db.from(table).select('*', { count: 'exact' }).order(orderBy).range(0, PAGE - 1);
  const rows = check(first, `list ${table}`) ?? [];
  const total = first.count ?? rows.length;
  const pages = await Promise.all(
    Array.from({ length: Math.max(0, Math.ceil(total / PAGE) - 1) }, (_, i) =>
      db.from(table).select('*').order(orderBy).range((i + 1) * PAGE, (i + 2) * PAGE - 1).then((r) => check(r, `list ${table}`) ?? []),
    ),
  );
  return rows.concat(...pages);
}

export function supabaseCollection<K extends CollectionKey>(table: string, db: Db = getSupabaseAdmin): Collection<K> {
  return {
    async list() {
      return (await selectAll(db(), table)).map((r) => fromRow<Row<K>>(r));
    },
    async get(id: string) {
      const row = check(await db().from(table).select('*').eq('id', id).maybeSingle(), `read ${table}`);
      return row ? fromRow<Row<K>>(row) : null;
    },
    async insert(row: Row<K>) {
      check(await db().from(table).insert(toRow(row)), `insert into ${table}`);
      return row;
    },
    /** Bulk insert in batches of 500 rows per request (CSV import). */
    async insertMany(list: Row<K>[]) {
      for (let i = 0; i < list.length; i += 500) {
        check(await db().from(table).insert(list.slice(i, i + 500).map(toRow)), `insert into ${table}`);
      }
    },
    async update(id: string, patch: Partial<Row<K>>) {
      const row = check(await db().from(table).update(toRow(patch)).eq('id', id).select().maybeSingle(), `update ${table}`);
      if (!row) throw new Error(`${table} ${id} not found`);
      return fromRow<Row<K>>(row);
    },
    async remove() {
      throw new Error(`${table}: IRIMS records are never deleted (BR-002).`);
    },
  };
}

/**
 * Disasters keep their affected households in a link table (disaster_affected_households); the
 * module still sees a Disaster with an affectedHouseholdIds array.
 */
export function supabaseDisasterCollection(db: Db = getSupabaseAdmin): Collection<'disasters'> {
  const LINKS = 'disaster_affected_households';
  const base = supabaseCollection<'disasters'>('disasters', db);
  const withoutLinks = (d: Partial<Disaster>) => {
    const { affectedHouseholdIds: _ids, ...rest } = d;
    return rest;
  };
  const linksOf = async (id: string) =>
    (check(await db().from(LINKS).select('household_id').eq('disaster_id', id), `read ${LINKS}`) ?? []).map((l) => String(l.household_id));

  /** Applies only the difference, so a failure part-way never wipes the whole list. */
  async function setLinks(id: string, wanted: string[]) {
    const current = await linksOf(id);
    const removed = current.filter((h) => !wanted.includes(h));
    const added = [...new Set(wanted)].filter((h) => !current.includes(h));
    if (removed.length) check(await db().from(LINKS).delete().eq('disaster_id', id).in('household_id', removed), `update ${LINKS}`);
    if (added.length) check(await db().from(LINKS).insert(added.map((household_id) => ({ disaster_id: id, household_id }))), `update ${LINKS}`);
  }

  const self: Collection<'disasters'> = {
    async list() {
      const [disasters, links] = await Promise.all([selectAll(db(), 'disasters'), selectAll(db(), LINKS, 'disaster_id')]);
      const byDisaster = new Map<string, string[]>();
      for (const l of links) byDisaster.set(String(l.disaster_id), [...(byDisaster.get(String(l.disaster_id)) ?? []), String(l.household_id)]);
      return disasters.map((d) => ({ ...fromRow<Disaster>(d), affectedHouseholdIds: byDisaster.get(String(d.id)) ?? [] }));
    },
    async get(id: string) {
      const d = check(await db().from('disasters').select('*').eq('id', id).maybeSingle(), 'read disasters');
      return d ? { ...fromRow<Disaster>(d), affectedHouseholdIds: await linksOf(id) } : null;
    },
    async insert(row: Disaster) {
      check(await db().from('disasters').insert(toRow(withoutLinks(row))), 'insert into disasters');
      await setLinks(row.id, row.affectedHouseholdIds);
      return row;
    },
    async update(id: string, patch: Partial<Disaster>) {
      const fields = withoutLinks(patch);
      if (Object.keys(fields).length) await base.update(id, fields);
      if (patch.affectedHouseholdIds) await setLinks(id, patch.affectedHouseholdIds);
      const updated = await self.get(id);
      if (!updated) throw new Error(`disasters ${id} not found`);
      return updated;
    },
    async insertMany(list: Disaster[]) {
      for (const d of list) await self.insert(d);
    },
    remove: base.remove,
  };
  return self;
}

/** Supabase when server/.env has the Supabase URL and service key; otherwise the temporary local store. */
export const collection = <K extends CollectionKey>(key: K, table: string): Collection<K> =>
  isSupabaseConfigured() ? supabaseCollection<K>(table) : localCollection(key);

export const dataStore = () => (isSupabaseConfigured() ? 'supabase' : 'local');
