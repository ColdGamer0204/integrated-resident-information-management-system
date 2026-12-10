import type { Role } from './types';

export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Administrator',
  personnel: 'Barangay Staff',
  health: 'Health Personnel',
};

const dateFmt = new Intl.DateTimeFormat('en-PH', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
const dateTimeFmt = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' });

/** '2026-11-03' → 'Nov 3, 2026'. */
export const formatDate = (d: string | null | undefined) => (d ? dateFmt.format(new Date(`${d.slice(0, 10)}T00:00:00Z`)) : '—');
export const formatDateTime = (iso: string) => dateTimeFmt.format(new Date(iso));
/** 'transferred-out' → 'Transferred out'. Names that already start with a capital ('Purok Lawaan-A') stay as they are. */
export const capitalize = (s: string) => (/^[a-z]/.test(s) ? s[0].toUpperCase() + s.slice(1).replace(/-/g, ' ') : s);
export const todayIso = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
