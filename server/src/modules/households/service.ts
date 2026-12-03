import { z } from 'zod';
import { newId, nowIso } from '../../shared/ids.js';
import { householdMembershipRepository, householdRepository, residentRepository } from '../../data-access/resident-household/index.js';
import { activityRepository } from '../../data-access/user-role-audit/index.js';
import type { AuthUser } from '../../request-handler/index.js';
import { AppError, notFound, parseInput } from '../../shared/errors.js';
import {
  PUROKS,
  RELATIONSHIPS,
  RESIDENCY_TYPES,
  type Household,
  type HouseholdDetail,
  type HouseholdListItem,
  type Resident,
} from '../../shared/types.js';
import { fullName, matches, oneOf, optionalNumber, optionalOneOf, optionalText, requiredText, today } from '../../shared/validation.js';
import { toListItem } from '../residents/service.js';

/**
 * Household Management module — FR-003, FR-004, FR-005; BR-001.
 * Owns household membership (LW9 F4): it is the only code that sets a resident's householdId.
 */

export const householdInputSchema = z.object({
  householdNumber: requiredText('Household / family number', 30),
  householdName: optionalText('Household name', 80),
  purok: oneOf('Purok', PUROKS),
  address: requiredText('Address', 200),
  residencyType: optionalOneOf('Residency', RESIDENCY_TYPES),
  yearsOfResidency: optionalNumber('Length of residency (years)', 0, 120),
});

const memberInputSchema = z.object({
  residentId: requiredText('Resident'),
  relationshipToHead: oneOf('Relationship to head', RELATIONSHIPS),
});

// Residents grouped by household once per list (keyed by the array) instead of filtering all residents per household.
const memberIndexes = new WeakMap<Resident[], Map<string, Resident[]>>();
function membersOf(householdId: string, residents: Resident[]) {
  let index = memberIndexes.get(residents);
  if (!index) {
    index = new Map();
    for (const r of residents) if (r.householdId) index.set(r.householdId, [...(index.get(r.householdId) ?? []), r]);
    memberIndexes.set(residents, index);
  }
  return index.get(householdId) ?? [];
}

export function toHouseholdListItem(h: Household, residents: Resident[]): HouseholdListItem {
  const members = membersOf(h.id, residents);
  const head = members.find((r) => r.relationshipToHead === 'Head' && r.status === 'active');
  return {
    ...h,
    memberCount: members.length,
    activeMemberCount: members.filter((r) => r.status === 'active').length,
    headName: head ? fullName(head) : null,
  };
}

export async function listHouseholds(filter: { q?: string; purok?: string } = {}): Promise<HouseholdListItem[]> {
  const [households, residents] = await Promise.all([householdRepository.list(), residentRepository.list()]);
  return households
    .map((h) => toHouseholdListItem(h, residents))
    .filter(
      (h) =>
        matches(filter.q ?? '', h.householdNumber, h.id, h.householdName, h.address, h.headName, h.purok) &&
        (!filter.purok || h.purok === filter.purok),
    )
    .sort((a, b) => a.householdNumber.localeCompare(b.householdNumber, undefined, { numeric: true }));
}

export async function getHousehold(id: string): Promise<HouseholdDetail> {
  const household = await householdRepository.get(id);
  if (!household) throw notFound('Household');
  const [residents, households] = await Promise.all([residentRepository.list(), householdRepository.list()]);
  const members = residents
    .filter((r) => r.householdId === id)
    .map((r) => toListItem(r, households))
    .sort((a, b) => Number(b.relationshipToHead === 'Head') - Number(a.relationshipToHead === 'Head') || b.age - a.age);
  return { ...toHouseholdListItem(household, residents), members };
}

async function assertUniqueNumber(householdNumber: string, exceptId?: string) {
  const taken = (await householdRepository.list()).some(
    (h) => h.id !== exceptId && h.householdNumber.toLowerCase() === householdNumber.toLowerCase(),
  );
  // ponytail: exact-match duplicate rule until the barangay confirms the numbering format (OI-02).
  if (taken) {
    throw new AppError(409, 'Please correct the highlighted fields.', {
      householdNumber: 'This household / family number is already in use.',
    });
  }
}

export async function createHousehold(body: unknown, user: AuthUser): Promise<HouseholdDetail> {
  const input = parseInput(householdInputSchema, body);

  await assertUniqueNumber(input.householdNumber);

  const now = nowIso();
  const household: Household = { id: newId('hh'), ...input, createdAt: now, updatedAt: now };
  await householdRepository.insert(household);
  await activityRepository.record(user, 'Created household', 'household', household.id, household.householdNumber);
  return getHousehold(household.id);
}

export async function updateHousehold(id: string, body: unknown, user: AuthUser): Promise<HouseholdDetail> {
  if (!(await householdRepository.get(id))) throw notFound('Household');
  const input = parseInput(householdInputSchema, body);

  await assertUniqueNumber(input.householdNumber, id);

  await householdRepository.update(id, { ...input, updatedAt: nowIso() });
  await activityRepository.record(user, 'Updated household', 'household', id, input.householdNumber);
  return getHousehold(id);
}

/** FR-004: add an existing resident to a household. One household per resident; one active head per household. */
export async function addMember(householdId: string, body: unknown, user: AuthUser): Promise<HouseholdDetail> {
  const household = await householdRepository.get(householdId);
  if (!household) throw notFound('Household');
  const input = parseInput(memberInputSchema, body);
  const resident = await residentRepository.get(input.residentId);
  if (!resident) throw notFound('Resident');

  if (resident.status !== 'active') throw new AppError(400, `Only active residents can be added (this resident is ${resident.status}).`);
  if (resident.householdId === householdId) throw new AppError(409, 'This resident is already a member of this household.');
  if (resident.householdId) {
    const other = await householdRepository.get(resident.householdId);
    throw new AppError(409, `This resident already belongs to household ${other?.householdNumber ?? ''}. Remove them from that household first.`);
  }
  await assertSingleHead(householdId, input.relationshipToHead);

  await residentRepository.update(resident.id, { householdId, relationshipToHead: input.relationshipToHead, updatedAt: nowIso() });
  await householdMembershipRepository.insert({
    id: newId('hm'),
    residentId: resident.id,
    householdId,
    familyPosition: input.relationshipToHead,
    startDate: today(),
    endDate: null,
    endReason: '',
  });
  await activityRepository.record(user, 'Added household member', 'household', householdId, `${fullName(resident)} → ${household.householdNumber}`);
  return getHousehold(householdId);
}

/** Changes a member's relationship to the household head. */
export async function updateMember(householdId: string, residentId: string, body: unknown, user: AuthUser) {
  const resident = await residentRepository.get(residentId);
  if (!resident || resident.householdId !== householdId) throw notFound('Household member');
  const { relationshipToHead } = parseInput(memberInputSchema, { ...(body as object), residentId });

  await assertSingleHead(householdId, relationshipToHead, residentId);

  await residentRepository.update(residentId, { relationshipToHead, updatedAt: nowIso() });
  const open = await openMembership(residentId, householdId);
  if (open) await householdMembershipRepository.update(open.id, { familyPosition: relationshipToHead });
  await activityRepository.record(user, 'Updated household member', 'household', householdId, `${fullName(resident)}: ${relationshipToHead}`);
  return getHousehold(householdId);
}

async function openMembership(residentId: string, householdId: string) {
  return (await householdMembershipRepository.list()).find((m) => m.residentId === residentId && m.householdId === householdId && !m.endDate) ?? null;
}

/**
 * FR-005: ends the membership — the resident record and the membership history are kept (BR-002).
 * Also called by Resident Management when a resident transfers out (LW4 FR-08).
 */
export async function removeMember(householdId: string, residentId: string, user: AuthUser, reason = 'Removed from household'): Promise<HouseholdDetail> {
  const household = await householdRepository.get(householdId);
  const resident = await residentRepository.get(residentId);
  if (!household || !resident || resident.householdId !== householdId) throw notFound('Household member');

  await residentRepository.update(residentId, { householdId: null, relationshipToHead: null, updatedAt: nowIso() });
  const open = await openMembership(residentId, householdId);
  if (open) await householdMembershipRepository.update(open.id, { endDate: today(), endReason: reason });
  await activityRepository.record(user, 'Removed household member', 'household', householdId, `${fullName(resident)} ← ${household.householdNumber}`);
  return getHousehold(householdId);
}

async function assertSingleHead(householdId: string, relationship: string, exceptResidentId?: string) {
  if (relationship !== 'Head') return;
  const head = (await residentRepository.list()).find(
    (r) => r.householdId === householdId && r.relationshipToHead === 'Head' && r.status === 'active' && r.id !== exceptResidentId,
  );
  if (head) throw new AppError(409, `${fullName(head)} is already the household head. Change their relationship first.`);
}
