import type { ResidentListItem, StatusHistoryEntry, YearlyReport, YearRow } from '../../shared/types.js';

/**
 * Yearly resident report (FR-014): residents added, deaths and transfers per year, with a short analysis.
 * Everything comes from the status history, so no extra data is stored. A resident counts in the year of
 * their "Date registered" (the effective date of the registration entry).
 */

const yearOf = (isoDate: string) => Number(isoDate.slice(0, 4));
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

/** Status entries that still stand: a correction cancels the change before it (OI-15). */
function standingEntries(history: StatusHistoryEntry[]) {
  const kept: StatusHistoryEntry[] = [];
  for (const h of [...history].sort((a, b) => a.recordedAt.localeCompare(b.recordedAt))) {
    if (h.isCorrection) kept.pop();
    else kept.push(h);
  }
  return kept;
}

function top(rows: ResidentListItem[]): [string, number] | null {
  const counts = new Map<string, number>();
  for (const r of rows) if (r.purok) counts.set(r.purok, (counts.get(r.purok) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], undefined, { numeric: true }))[0] ?? null;
}

function change(now: number, before: number, beforeYear: number) {
  if (now === before) return `the same as ${beforeYear}`;
  const word = now > before ? 'more' : 'fewer';
  const percent = before ? ` (${now > before ? '+' : '−'}${Math.round((Math.abs(now - before) / before) * 100)}%)` : '';
  return `${Math.abs(now - before).toLocaleString('en-US')} ${word} than ${beforeYear}${percent}`;
}

function analyseYear(y: YearRow, previous: YearRow | undefined, added: ResidentListItem[], thisYear: number): string[] {
  const soFar = y.year === thisYear ? ' so far' : '';
  const out = [`${plural(y.added, 'resident was', 'residents were')} added in ${y.year}${soFar}${previous ? `, ${change(y.added, previous.added, previous.year)}` : ''}.`];
  if (y.added) {
    const sources = [y.newborn && plural(y.newborn, 'newborn'), y.transferredIn && `${y.transferredIn.toLocaleString('en-US')} transferred in`, y.existing && plural(y.existing, 'existing resident')];
    out.push(`By source: ${sources.filter(Boolean).join(', ')}.`);
    const purok = top(added);
    if (purok) out.push(`${purok[0]} had the most new residents (${purok[1].toLocaleString('en-US')} of ${y.added.toLocaleString('en-US')}).`);
  }
  out.push(`${plural(y.deceased, 'death')} and ${plural(y.transferredOut, 'transfer')} out were recorded.`);
  out.push(`${plural(y.activeAtEnd, 'resident was', 'residents were')} active ${soFar ? 'as of today' : `at the end of ${y.year}`}.`);
  return out;
}

function analyseAll(years: YearRow[], added: ResidentListItem[], thisYear: number): string[] {
  const total = years.reduce((n, y) => n + y.added, 0);
  if (!total) return [];
  const first = years[0];
  const last = years[years.length - 1];
  const out = [
    first === last
      ? `All ${plural(total, 'resident')} on record ${total === 1 ? 'was' : 'were'} added in ${first.year}. Comparisons between years appear once there are residents from another year.`
      : `${plural(total, 'resident was', 'residents were')} added from ${first.year} to ${last.year}.`,
  ];
  if (first !== last) {
    const most = Math.max(...years.map((y) => y.added));
    const peaks = years.filter((y) => y.added === most).map((y) => y.year);
    out.push(`Most residents were added in ${peaks.join(' and ')} (${most.toLocaleString('en-US')}${peaks.length > 1 ? ' each' : ''}).`);
    const complete = years.filter((y) => y.year < thisYear);
    if (complete.length > 1) {
      const average = complete.reduce((n, y) => n + y.added, 0) / complete.length;
      out.push(`Average per completed year: ${average.toLocaleString('en-US', { maximumFractionDigits: 1 })}.`);
    }
    out.push(`${last.year} so far: ${last.added.toLocaleString('en-US')} added, ${change(last.added, years[years.length - 2].added, last.year - 1)}. The year is not finished yet.`);
  }
  const purok = top(added);
  if (purok) out.push(`${purok[0]} has the most residents added overall (${purok[1].toLocaleString('en-US')}).`);
  return out;
}

export function buildYearlyReport(residents: ResidentListItem[], history: StatusHistoryEntry[], today: string, selectedYear?: number): Omit<YearlyReport, 'generatedAt'> {
  const thisYear = yearOf(today);
  const byResident = new Map<string, StatusHistoryEntry[]>();
  for (const h of history) {
    const list = byResident.get(h.residentId);
    if (list) list.push(h);
    else byResident.set(h.residentId, [h]);
  }

  const found = new Map<number, YearRow>();
  const row = (year: number) => {
    let y = found.get(year);
    if (!y) found.set(year, (y = { year, added: 0, newborn: 0, transferredIn: 0, existing: 0, deceased: 0, transferredOut: 0, activeAtEnd: 0 }));
    return y;
  };

  const registered = residents.map((r) => {
    const [registration, ...changes] = standingEntries(byResident.get(r.id) ?? []);
    const registeredOn = registration?.effectiveDate ?? r.createdAt.slice(0, 10);
    let year = yearOf(registeredOn);
    const y = row(year);
    y.added++;
    if (registration?.reason.endsWith('Newborn')) y.newborn++;
    else if (registration?.reason.endsWith('Transferred in')) y.transferredIn++;
    else y.existing++;
    // activeAtEnd holds the yearly change here and becomes a running total below.
    // Residents imported as already deceased or transferred were never active, and their date is unknown.
    if ((registration?.toStatus ?? r.status) === 'active') y.activeAtEnd++;
    for (const c of changes) {
      year = Math.max(year, yearOf(c.effectiveDate)); // a change cannot count before the resident was registered
      const at = row(year);
      if (c.toStatus === 'deceased') at.deceased++;
      if (c.toStatus === 'transferred-out') at.transferredOut++;
      at.activeAtEnd += (c.toStatus === 'active' ? 1 : 0) - (c.fromStatus === 'active' ? 1 : 0);
    }
    return { ...r, registeredOn };
  });

  const years: YearRow[] = [];
  let active = 0;
  if (found.size) {
    for (let year = Math.min(...found.keys()); year <= thisYear; year++) {
      const y = row(year);
      active += y.activeAtEnd;
      years.push({ ...y, activeAtEnd: active });
    }
  }

  const rows = registered
    .filter((r) => !selectedYear || yearOf(r.registeredOn) === selectedYear)
    .sort((a, b) => b.registeredOn.localeCompare(a.registeredOn) || a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName));
  const i = years.findIndex((y) => y.year === selectedYear);
  const analysis = selectedYear ? (i < 0 ? [] : analyseYear(years[i], years[i - 1], rows, thisYear)) : analyseAll(years, rows, thisYear);
  return { years, rows, analysis };
}
