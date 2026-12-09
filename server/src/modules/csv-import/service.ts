import { z } from 'zod';
import { activityRepository } from '../../data-access/user-role-audit/index.js';
import {
  householdMembershipRepository,
  householdRepository,
  residentRepository,
  statusHistoryRepository,
} from '../../data-access/resident-household/index.js';
import type { AuthUser } from '../../request-handler/index.js';
import { parseInput } from '../../shared/errors.js';
import type { LocalDatabase } from '../../shared/types.js';
import { buildImport, ImportError, summariseWarnings } from '../../tools/import-csv.js';

/**
 * Bulk import of residents and households from the two CSV files (Administrator only, OI-18).
 * Uses the same rules as `npm run import-csv`: every row is validated first and nothing is written
 * if any row has a problem. Records whose IDs already exist are skipped, never duplicated or
 * overwritten, so the same files can be imported again safely.
 */

const MAX_CSV = 2_000_000; // characters per file; both files together must stay under Vercel's 4.5 MB request limit
const fileName = z.string().trim().max(120).optional(); // only shown in messages and the status-history reason
const importSchema = z.object({
  residentsCsv: z.string().min(1, 'Choose the residents CSV file').max(MAX_CSV, 'The residents file is too large (split it into smaller files)'),
  householdsCsv: z.string().min(1, 'Choose the households CSV file').max(MAX_CSV, 'The households file is too large (split it into smaller files)'),
  residentsFileName: fileName,
  householdsFileName: fileName,
});

const MAX_PROBLEMS_SHOWN = 50;

async function plan(body: unknown, user: AuthUser) {
  const input = parseInput(importSchema, body);
  const [residents, households] = await Promise.all([residentRepository.list(), householdRepository.list()]);
  // Only residents and households are needed for the checks; the other lists start empty so that
  // everything buildImport adds to them is new.
  const current = { residents, households, statusHistory: [], householdMemberships: [], activities: [] } as unknown as LocalDatabase;
  try {
    const { db, report } = buildImport(current, input.residentsCsv, input.householdsCsv, {
      residentsFile: input.residentsFileName || 'residents CSV',
      householdsFile: input.householdsFileName || 'households CSV',
      by: user.email ?? user.id,
    });
    const added = {
      households: db.households.slice(households.length),
      residents: db.residents.slice(residents.length),
      statusHistory: db.statusHistory,
      memberships: db.householdMemberships,
      activities: db.activities,
    };
    const summary = { ok: true as const, ...report, warnings: summariseWarnings(report.warnings) };
    return { summary, added };
  } catch (e) {
    if (!(e instanceof ImportError)) throw e;
    return {
      summary: { ok: false as const, error: e.message, totalProblems: e.problems.length, problems: e.problems.slice(0, MAX_PROBLEMS_SHOWN) },
      added: null,
    };
  }
}

/** Checks the files and reports what would be added. Writes nothing. */
export async function previewImport(body: unknown, user: AuthUser) {
  return (await plan(body, user)).summary;
}

/** Validates again on the current records, then adds only the new households and residents. */
export async function runImport(body: unknown, user: AuthUser) {
  const { summary, added } = await plan(body, user);
  if (!added) return summary;
  // Order follows the foreign keys. If a request fails part-way, importing the same files again
  // skips what was already added.
  await householdRepository.insertMany(added.households);
  await residentRepository.insertMany(added.residents);
  await statusHistoryRepository.insertMany(added.statusHistory);
  await householdMembershipRepository.insertMany(added.memberships);
  for (const a of added.activities) await activityRepository.add(a);

  // Verify: every resident and household from the files is now stored.
  const [residents, households] = await Promise.all([residentRepository.list(), householdRepository.list()]);
  const rIds = new Set(residents.map((r) => r.id));
  const hIds = new Set(households.map((h) => h.id));
  const missing = [
    ...added.residents.filter((r) => !rIds.has(r.id)).map((r) => r.id),
    ...added.households.filter((h) => !hIds.has(h.id)).map((h) => h.id),
  ];
  return { ...summary, verified: missing.length === 0, missing: missing.slice(0, MAX_PROBLEMS_SHOWN), totals: { residents: residents.length, households: households.length } };
}
