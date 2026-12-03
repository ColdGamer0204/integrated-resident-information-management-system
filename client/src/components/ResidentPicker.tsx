import { useId, useState } from 'react';
import { withQuery } from '../lib/api';
import { useApi, useDebounced } from '../lib/hooks';
import type { Page, ResidentListItem } from '../lib/types';

const LIMIT = 100;

/**
 * Searchable resident selector. Search and `filter` (e.g. active females only) run on the server and
 * only the first 100 matches are sent, so the picker stays fast with thousands of residents.
 */
export function ResidentPicker({
  label = 'Resident',
  value,
  onChange,
  filter = {},
  error,
  required,
}: {
  label?: string;
  value: string;
  onChange: (id: string) => void;
  filter?: Record<string, string>;
  error?: string;
  required?: boolean;
}) {
  const id = useId();
  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim());
  const { data, loading } = useApi<Page<ResidentListItem>>(withQuery('/residents', { ...filter, q, page: '1', pageSize: String(LIMIT) }));
  // Keep the chosen resident listed even when the current search no longer includes them.
  const listed = data?.items.some((r) => r.id === value) ?? true;
  const { data: chosen } = useApi<ResidentListItem>(value && !listed ? `/residents/${encodeURIComponent(value)}` : null);
  const matches = [...(chosen && chosen.id === value && !listed ? [chosen] : []), ...(data?.items ?? [])];

  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-slate-700">
        {label}
        {required && <span className="text-red-600" aria-hidden> *</span>}
      </label>
      <input
        type="search"
        placeholder="Type a name, resident ID or purok…"
        aria-label={`Filter ${label.toLowerCase()} list`}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="mt-1 block w-full rounded-t-md border border-b-0 border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-100"
      />
      <select
        id={id}
        size={6}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={!!error}
        className={`block w-full rounded-b-md border px-1 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-brand-100 ${error ? 'border-red-400' : 'border-slate-300'}`}
      >
        {/* Without an empty option React pre-highlights the first resident while the value is still '',
            so clicking that name would not register a change. */}
        <option value="" hidden />
        {loading && !data && <option disabled>Loading residents…</option>}
        {data && matches.length === 0 && <option disabled>No matching residents.</option>}
        {data && data.total > LIMIT && <option disabled>Showing {LIMIT} of {data.total.toLocaleString()} — type to narrow the list</option>}
        {matches.map((r) => (
          <option key={r.id} value={r.id}>
            {r.fullName} · {r.age} yrs · {r.purok || 'No purok'}
            {r.householdNumber ? ` · ${r.householdNumber}` : ''}
          </option>
        ))}
      </select>
      {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
    </div>
  );
}
