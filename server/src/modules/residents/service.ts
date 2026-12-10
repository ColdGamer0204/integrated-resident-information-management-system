import { z } from 'zod';
import {
  householdMembershipRepository,
  householdRepository,
  residentRepository,
  statusHistoryRepository,
} from '../../data-access/resident-household/index.js';
import { activityRepository } from '../../data-access/user-role-audit/index.js';
import type { AuthUser } from '../../request-handler/index.js';
import { AppError, notFound, parseInput } from '../../shared/errors.js';
import {
  CIVIL_STATUSES,
  EDUCATION_LEVELS,
  PUROKS,
  REGISTRATION_TYPES,
  RESIDENT_STATUSES,
  SEXES,
  type Household,
  type Resident,
  type ResidentDetail,
  type StatusHistoryEntry,
  type ResidentListItem,
} from '../../shared/types.js';
import {
  ageOn,
  fullName,
  matches,
  oneOf,
  optionalOneOf,
  optionalText,
  requiredDate,
  requiredText,
  today,
} from '../../shared/validation.js';
import { newId, nowIso } from '../../shared/ids.js';
import { removeMember } from '../households/service.js';

/** Resident Management module — FR-001, FR-002, FR-006, FR-007; BR-001, BR-002. */

// OI-01: only name, sex and birthdate are required until the official form fields are confirmed.
export const residentInputSchema = z.object({
  firstName: requiredText('First name', 60),
  middleName: optionalText('Middle name', 60),
  lastName: requiredText('Last name', 60),
  suffix: optionalText('Suffix', 10),
  sex: oneOf('Sex', SEXES),
  birthDate: requiredDate('Birthdate'),
  civilStatus: optionalOneOf('Civil status', CIVIL_STATUSES),
  purok: optionalOneOf('Purok', PUROKS),
  address: optionalText('Address', 200),
  contactNumber: optionalText('Contact number', 20).refine(
    (v) => v === '' || /^(\+63|0)9\d{9}$/.test(v.replace(/[\s-]/g, '')),
    'Enter a valid mobile number (e.g. 09171234567).',
  ),
  occupation: optionalText('Occupation', 80),
  educationalAttainment: optionalOneOf('Educational attainment', EDUCATION_LEVELS),
  religion: optionalText('Religion', 60),
  isPwd: z.boolean().default(false),
  is4psMember: z.boolean().default(false),
});

const correctionInputSchema = z.object({
  correctedStatus: oneOf('Corrected status', RESIDENT_STATUSES),
  reason: requiredText('Reason for correction', 300),
});

const registrationSchema = z.object({
  registrationType: oneOf('Registration type', REGISTRATION_TYPES).default('Existing resident'),
  // The yearly report counts a resident in this year, so records from previous years keep their real date.
  registeredOn: requiredDate('Date registered').default(() => today()),
});

const statusInputSchema = z.object({
  status: oneOf('Status', RESIDENT_STATUSES),
  effectiveDate: requiredDate('Effective date'),
  reason: optionalText('Reason / reference', 300),
  endHouseholdMembership: z.boolean().default(false),
});

// One id → household index per list (keyed by the array), so mapping 4,000 residents is not 4,000 × 800 scans.
const householdIndexes = new WeakMap<Household[], Map<string, Household>>();
const householdIndex = (households: Household[]) => {
  let index = householdIndexes.get(households);
  if (!index) householdIndexes.set(households, (index = new Map(households.map((h) => [h.id, h]))));
  return index;
};

export function toListItem(r: Resident, households: Household[]): ResidentListItem {
  return {
    ...r,
    fullName: fullName(r),
    age: ageOn(r.birthDate),
    householdNumber: (r.householdId && householdIndex(households).get(r.householdId)?.householdNumber) || null,
  };
}

export interface ResidentFilter {
  q?: string;
  purok?: string;
  status?: string;
  sex?: string;
  education?: string;
  household?: string; // 'none' = not assigned to a household
}

/** FR-002: search by name, resident ID, household number or address; filter by purok, status, sex, education, household. */
export async function listResidents(filter: ResidentFilter = {}): Promise<ResidentListItem[]> {
  const [residents, households] = await Promise.all([residentRepository.list(), householdRepository.list()]);
  return residents
    .map((r) => toListItem(r, households))
    .filter(
      (r) =>
        matches(filter.q ?? '', r.fullName, `${r.firstName} ${r.lastName}`, r.id, r.householdNumber, r.address, r.purok) &&
        (!filter.purok || r.purok === filter.purok) &&
        (!filter.status || r.status === filter.status) &&
        (!filter.sex || r.sex === filter.sex) &&
        (!filter.education || r.educationalAttainment === filter.education) &&
        (!filter.household || (filter.household === 'none' ? !r.householdId : r.householdId === filter.household)),
    )
    .sort((a, b) => a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName));
}

export async function getResident(id: string): Promise<ResidentDetail> {
  const resident = await residentRepository.get(id);
  if (!resident) throw notFound('Resident');
  const households = await householdRepository.list();
  const history = (await statusHistoryRepository.list())
    .filter((h) => h.residentId === id)
    .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
  const memberships = (await householdMembershipRepository.list())
    .filter((m) => m.residentId === id)
    .map((m) => ({ ...m, householdNumber: households.find((h) => h.id === m.householdId)?.householdNumber ?? '—' }))
    .sort((a, b) => b.startDate.localeCompare(a.startDate));
  return {
    ...toListItem(resident, households),
    household: households.find((h) => h.id === resident.householdId) ?? null,
    statusHistory: history,
    householdHistory: memberships,
    correctableTo: correctionTarget(history),
  };
}

/**
 * A correction reverts the most recent status change, so normal lifecycle rules still govern every
 * forward change. Nothing to correct when the last entry is the registration or is itself a correction.
 */
function correctionTarget(newestFirst: StatusHistoryEntry[]) {
  const last = newestFirst[0];
  return last && last.fromStatus && !last.isCorrection ? last.fromStatus : null;
}

/** Flags a likely duplicate: same first name, last name and birthdate (FR-016). */
async function assertNotDuplicate(input: z.infer<typeof residentInputSchema>, exceptId?: string) {
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const dup = (await residentRepository.list()).find(
    (r) =>
      r.id !== exceptId &&
      same(r.firstName, input.firstName) &&
      same(r.lastName, input.lastName) &&
      r.birthDate === input.birthDate,
  );
  if (dup) throw new AppError(409, `A resident with the same name and birthdate already exists (${fullName(dup)}).`);
}

/**
 * FR-001 / FR-007: register a resident. New residents start as active; the registration type
 * (existing, newborn, transferred in — LW4 FR-07/FR-08) is kept in the status history.
 */
export async function registerResident(body: unknown, user: AuthUser): Promise<ResidentDetail> {
  const input = parseInput(residentInputSchema, body);
  const { registrationType, registeredOn } = parseInput(registrationSchema, body);
  if (registeredOn < input.birthDate) {
    throw new AppError(400, 'Please correct the highlighted fields.', { registeredOn: 'Date registered cannot be before the birthdate.' });
  }

  await assertNotDuplicate(input);

  const now = nowIso();
  const resident: Resident = {
    id: newId('res'),
    ...input,
    status: 'active',
    householdId: null,
    relationshipToHead: null,
    createdAt: now,
    updatedAt: now,
  };
  await residentRepository.insert(resident);
  await statusHistoryRepository.insert({
    id: newId('sh'),
    residentId: resident.id,
    fromStatus: null,
    toStatus: 'active',
    effectiveDate: registeredOn,
    reason: `Registered – ${registrationType}`,
    recordedBy: user.email ?? user.id,
    recordedAt: now,
  });
  await activityRepository.record(user, 'Registered resident', 'resident', resident.id, fullName(resident));
  return getResident(resident.id);
}

export async function updateResident(id: string, body: unknown, user: AuthUser): Promise<ResidentDetail> {
  const existing = await residentRepository.get(id);
  if (!existing) throw notFound('Resident');
  const input = parseInput(residentInputSchema, body);

  await assertNotDuplicate(input, id);

  await residentRepository.update(id, { ...input, updatedAt: nowIso() });
  await activityRepository.record(user, 'Updated resident', 'resident', id, fullName(input));
  return getResident(id);
}

/**
 * FR-006: death and transfer are status changes; the record and its history are kept (BR-002).
 * Deceased is final — a mistaken entry needs an administrator correction process (not built).
 */
export async function changeResidentStatus(id: string, body: unknown, user: AuthUser): Promise<ResidentDetail> {
  const existing = await residentRepository.get(id);
  if (!existing) throw notFound('Resident');
  const input = parseInput(statusInputSchema, body);

  if (input.status === existing.status) throw new AppError(400, `The resident is already ${existing.status}.`);
  if (existing.status === 'deceased') {
    throw new AppError(400, 'A deceased resident’s status cannot be changed. Contact the administrator to correct an error.');
  }
  if (input.effectiveDate < existing.birthDate) {
    throw new AppError(400, 'Please correct the highlighted fields.', { effectiveDate: 'Effective date cannot be before the birthdate.' });
  }

  const now = nowIso();
  // LW4 FR-08: a transfer out can also end the household membership, via Household Management (LW9 F4).
  if (input.endHouseholdMembership && existing.householdId && input.status !== 'active') {
    await removeMember(existing.householdId, id, user, input.status === 'deceased' ? 'Deceased' : 'Transferred out');
  }
  await residentRepository.update(id, { status: input.status, updatedAt: now });
  await statusHistoryRepository.insert({
    id: newId('sh'),
    residentId: id,
    fromStatus: existing.status,
    toStatus: input.status,
    effectiveDate: input.effectiveDate,
    reason: input.reason,
    recordedBy: user.email ?? user.id,
    recordedAt: now,
  });
  await activityRepository.record(user, `Changed status to ${input.status.replace('-', ' ')}`, 'resident', id, fullName(existing));
  return getResident(id);
}

/**
 * Controlled status correction (OI-15, provisional): reverts a mistaken status change — for example a
 * resident wrongly marked deceased. Administrator only, reason required. The mistaken entry stays in
 * the history and a correction entry records the previous and corrected status, date and acting user.
 * Household membership ended by the mistaken change is NOT restored automatically (Households owns it).
 */
export async function correctResidentStatus(id: string, body: unknown, user: AuthUser): Promise<ResidentDetail> {
  const existing = await residentRepository.get(id);
  if (!existing) throw notFound('Resident');
  const input = parseInput(correctionInputSchema, body);

  const history = (await statusHistoryRepository.list())
    .filter((h) => h.residentId === id)
    .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
  const target = correctionTarget(history);
  if (!target) throw new AppError(400, 'There is no status change to correct for this resident.');
  if (input.correctedStatus !== target) {
    throw new AppError(400, 'Please correct the highlighted fields.', {
      correctedStatus: `A correction can only restore the status before the last change (${target}).`,
    });
  }

  const now = nowIso();
  await residentRepository.update(id, { status: target, updatedAt: now });
  await statusHistoryRepository.insert({
    id: newId('sh'),
    residentId: id,
    fromStatus: existing.status,
    toStatus: target,
    effectiveDate: today(),
    reason: input.reason,
    recordedBy: user.email ?? user.id,
    recordedAt: now,
    isCorrection: true,
  });
  await activityRepository.record(user, `Corrected status from ${existing.status.replace('-', ' ')} to ${target.replace('-', ' ')}`, 'resident', id, fullName(existing));
  return getResident(id);
}
