import { z } from 'zod';
import { householdRepository, residentRepository } from '../../data-access/resident-household/index.js';
import { disasterRepository } from '../../data-access/reporting/index.js';
import { activityRepository } from '../../data-access/user-role-audit/index.js';
import type { AuthUser } from '../../request-handler/index.js';
import { notFound, parseInput } from '../../shared/errors.js';
import { newId, nowIso } from '../../shared/ids.js';
import { DISASTER_TYPES, type Disaster, type DisasterDetail, type DisasterListItem, type Household, type Resident } from '../../shared/types.js';
import { matches, oneOf, optionalText, requiredDate, requiredText } from '../../shared/validation.js';
import { toHouseholdListItem } from '../households/service.js';
import { toListItem } from '../residents/service.js';

/**
 * Disaster Listing module — FR-008, BR-007.
 * Affected residents are derived from CURRENT household membership each time the listing is
 * generated, so it always reflects the latest records. Only active residents are listed.
 */

const disasterInputSchema = z.object({
  name: requiredText('Disaster / event name', 120),
  type: oneOf('Disaster type', DISASTER_TYPES),
  dateOccurred: requiredDate('Date occurred'),
  description: optionalText('Description', 1000),
  affectedHouseholdIds: z.array(z.string(), { error: 'Select the affected households.' }).default([]),
});

function affected(d: Disaster, households: Household[], residents: Resident[]) {
  const ids = new Set(d.affectedHouseholdIds);
  const hh = households.filter((h) => ids.has(h.id));
  const people = residents.filter((r) => r.status === 'active' && r.householdId && ids.has(r.householdId));
  return { hh, people };
}

export async function listDisasters(filter: { q?: string; type?: string } = {}): Promise<DisasterListItem[]> {
  const [disasters, households, residents] = await Promise.all([
    disasterRepository.list(),
    householdRepository.list(),
    residentRepository.list(),
  ]);
  return disasters
    .filter((d) => matches(filter.q ?? '', d.name, d.description, d.type) && (!filter.type || d.type === filter.type))
    .map((d) => {
      const { hh, people } = affected(d, households, residents);
      return { ...d, affectedHouseholdCount: hh.length, affectedResidentCount: people.length };
    })
    .sort((a, b) => b.dateOccurred.localeCompare(a.dateOccurred));
}

/** Generates the affected household and resident lists from current membership. */
export async function getDisaster(id: string): Promise<DisasterDetail> {
  const disaster = await disasterRepository.get(id);
  if (!disaster) throw notFound('Disaster record');
  const [households, residents] = await Promise.all([householdRepository.list(), residentRepository.list()]);
  const { hh, people } = affected(disaster, households, residents);
  return {
    ...disaster,
    affectedHouseholdCount: hh.length,
    affectedResidentCount: people.length,
    affectedHouseholds: hh.map((h) => toHouseholdListItem(h, residents)).sort((a, b) => a.purok.localeCompare(b.purok) || a.householdNumber.localeCompare(b.householdNumber, undefined, { numeric: true })),
    affectedResidents: people.map((r) => toListItem(r, households)).sort((a, b) => (a.householdNumber ?? '').localeCompare(b.householdNumber ?? '', undefined, { numeric: true }) || b.age - a.age),
    generatedAt: nowIso(),
  };
}

async function validate(body: unknown) {
  const input = parseInput(disasterInputSchema, body);
  const known = new Set((await householdRepository.list()).map((h) => h.id));
  input.affectedHouseholdIds = [...new Set(input.affectedHouseholdIds)].filter((id) => known.has(id));
  return input;
}

export async function createDisaster(body: unknown, user: AuthUser): Promise<DisasterDetail> {
  const input = await validate(body);

  const now = nowIso();
  const disaster: Disaster = { id: newId('dis'), ...input, recordedBy: user.email ?? user.id, createdAt: now, updatedAt: now };
  await disasterRepository.insert(disaster);
  await activityRepository.record(user, 'Recorded disaster', 'disaster', disaster.id, disaster.name);
  return getDisaster(disaster.id);
}

export async function updateDisaster(id: string, body: unknown, user: AuthUser): Promise<DisasterDetail> {
  if (!(await disasterRepository.get(id))) throw notFound('Disaster record');
  const input = await validate(body);

  await disasterRepository.update(id, { ...input, updatedAt: nowIso() });
  await activityRepository.record(user, 'Updated disaster', 'disaster', id, input.name);
  return getDisaster(id);
}
