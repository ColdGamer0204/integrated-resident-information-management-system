import type { SupabaseClient } from '@supabase/supabase-js';

type R = Record<string, unknown>;

/**
 * In-memory stand-in for the parts of supabase-js the IRIMS server uses (from/select/insert/update/
 * delete/eq/in/order/range/maybeSingle and auth.getUser). Like Supabase, a request returns at most
 * 1,000 rows and a duplicate primary key fails with Postgres code 23505. Test-only.
 */
export function createFakeSupabase(tables: Record<string, R[]>, users: Record<string, { id: string; email: string; role: string }>) {
  const requests: string[] = [];

  function from(table: string) {
    let op: 'select' | 'insert' | 'update' | 'delete' = 'select';
    let payload: R | R[] = {};
    const filters: ((r: R) => boolean)[] = [];
    let orderBy: string | null = null;
    let range: [number, number] | null = null;
    let withCount = false;
    let single = false;

    const builder = {
      select(_columns = '*', opts?: { count?: string }) {
        if (op === 'select') withCount = !!opts?.count;
        return builder;
      },
      insert(p: R | R[]) {
        op = 'insert';
        payload = p;
        return builder;
      },
      update(p: R) {
        op = 'update';
        payload = p;
        return builder;
      },
      delete() {
        op = 'delete';
        return builder;
      },
      eq(column: string, value: unknown) {
        filters.push((r) => r[column] === value);
        return builder;
      },
      in(column: string, values: unknown[]) {
        filters.push((r) => values.includes(r[column]));
        return builder;
      },
      order(column: string) {
        orderBy = column;
        return builder;
      },
      range(from: number, to: number) {
        range = [from, to];
        return builder;
      },
      maybeSingle() {
        single = true;
        return builder;
      },
      then<T>(resolve: (v: { data: unknown; error: unknown; count?: number | null }) => T, reject?: (e: unknown) => T) {
        return Promise.resolve(run()).then(resolve, reject);
      },
    };

    function run() {
      requests.push(`${op} ${table}`);
      const rows = (tables[table] ??= []);
      const hit = (r: R) => filters.every((f) => f(r));
      if (op === 'insert') {
        for (const p of ([] as R[]).concat(payload)) {
          if ('id' in p && rows.some((r) => r.id === p.id)) return { data: null, error: { code: '23505', message: `duplicate key value violates unique constraint "${table}_pkey"` } };
          rows.push(structuredClone(p));
        }
        return { data: null, error: null };
      }
      if (op === 'delete') {
        tables[table] = rows.filter((r) => !hit(r));
        return { data: null, error: null };
      }
      if (op === 'update') {
        const updated = rows.filter(hit).map((r) => Object.assign(r, structuredClone(payload)));
        return { data: single ? (updated[0] ? structuredClone(updated[0]) : null) : structuredClone(updated), error: null };
      }
      let data = rows.filter(hit).map((r) => structuredClone(r));
      if (orderBy) data.sort((a, b) => String(a[orderBy!]).localeCompare(String(b[orderBy!])));
      const count = data.length;
      if (range) data = data.slice(range[0], range[1] + 1);
      data = data.slice(0, 1000); // Supabase's default max rows per request
      if (single) return { data: data[0] ?? null, error: null };
      return { data, error: null, count: withCount ? count : null };
    }

    return builder;
  }

  const auth = {
    async getUser(token: string) {
      const u = users[token];
      return u
        ? { data: { user: { id: u.id, email: u.email, app_metadata: { role: u.role } } }, error: null }
        : { data: { user: null }, error: { message: 'invalid JWT' } };
    },
  };

  return { client: { from, auth } as unknown as SupabaseClient, tables, requests };
}
