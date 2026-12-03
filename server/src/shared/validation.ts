import { z } from 'zod';

/** Shared field validators (FR-016). Today's date is taken from the server clock. */

// Barangay is in the Philippines, so "today" is Manila time, not UTC. The formatter is built once:
// toLocaleDateString with a timeZone builds a new one per call (~0.2 ms), which is slow across 4,000 residents.
const manilaDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' });
export const today = () => manilaDate.format(new Date());

const isIsoDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

export const requiredText = (label: string, max = 100) =>
  z
    .string({ error: `${label} is required.` })
    .trim()
    .min(1, `${label} is required.`)
    .max(max, `${label} must be ${max} characters or fewer.`);

export const optionalText = (label: string, max = 200) =>
  z.string({ error: `${label} must be text.` }).trim().max(max, `${label} must be ${max} characters or fewer.`).default('');

export const requiredDate = (label: string, { allowFuture = false } = {}) =>
  z
    .string({ error: `${label} is required.` })
    .refine((v) => v !== '', `${label} is required.`)
    .refine(isIsoDate, `${label} must be a valid date.`)
    .refine((v) => allowFuture || v <= today(), `${label} cannot be in the future.`);

export const optionalDate = (label: string, { allowFuture = false } = {}) =>
  z
    .string({ error: `${label} must be a valid date.` })
    .nullable()
    .default(null)
    .refine((v) => !v || isIsoDate(v), `${label} must be a valid date.`)
    .refine((v) => allowFuture || !v || v <= today(), `${label} cannot be in the future.`)
    .transform((v) => v || null);

export const optionalNumber = (label: string, min: number, max: number) =>
  z
    .number({ error: `${label} must be a number.` })
    .min(min, `${label} must be at least ${min}.`)
    .max(max, `${label} must be at most ${max}.`)
    .nullable()
    .default(null);

export const oneOf = <T extends readonly [string, ...string[]]>(label: string, values: T) =>
  z.enum(values, { error: `Select a valid ${label.toLowerCase()}.` });

/** Optional pick-list value: empty string allowed. */
export const optionalOneOf = (label: string, values: readonly string[]) =>
  z
    .string()
    .default('')
    .refine((v) => v === '' || values.includes(v), `Select a valid ${label.toLowerCase()}.`);

export function ageOn(birthDate: string, on = today()): number {
  const [by, bm, bd] = birthDate.split('-').map(Number);
  const [ty, tm, td] = on.split('-').map(Number);
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}

export const fullName = (r: { firstName: string; middleName: string; lastName: string; suffix: string }) =>
  [r.firstName, r.middleName ? `${r.middleName[0]}.` : '', r.lastName, r.suffix].filter(Boolean).join(' ');

/** Case-insensitive "contains" match across several fields (FR-002 search). */
export const matches = (q: string, ...values: (string | null | undefined)[]) =>
  !q || values.some((v) => v?.toLowerCase().includes(q.toLowerCase()));

/** Reads a single query-string value as trimmed text ('' when missing). */
export const queryParam = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/**
 * Returns one page of `rows` when the request asks for `?page=` (1-based, `pageSize` 1–200, default 50).
 * Without `page` the full array is returned, so existing callers keep working.
 */
export function paged<T>(rows: T[], query: Record<string, unknown>) {
  const page = Number(queryParam(query.page));
  if (!queryParam(query.page)) return rows;
  const pageSize = Math.min(200, Math.max(1, Number(queryParam(query.pageSize)) || 50));
  const p = Math.max(1, Math.min(Number.isInteger(page) ? page : 1, Math.ceil(rows.length / pageSize) || 1));
  return { items: rows.slice((p - 1) * pageSize, p * pageSize), total: rows.length, page: p, pageSize };
}
