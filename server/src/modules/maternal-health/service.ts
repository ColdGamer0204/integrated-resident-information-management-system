import { z } from 'zod';
import { pregnancyRepository, prenatalVisitRepository } from '../../data-access/health-records/index.js';
import { residentRepository } from '../../data-access/resident-household/index.js';
import { activityRepository } from '../../data-access/user-role-audit/index.js';
import type { AuthUser } from '../../request-handler/index.js';
import { AppError, notFound, parseInput } from '../../shared/errors.js';
import { newId, nowIso } from '../../shared/ids.js';
import {
  PREGNANCY_STATUSES,
  type Pregnancy,
  type PregnancyDetail,
  type PregnancyListItem,
  type PrenatalVisit,
  type Resident,
} from '../../shared/types.js';
import {
  ageOn,
  fullName,
  matches,
  oneOf,
  optionalDate,
  optionalNumber,
  optionalText,
  requiredDate,
  requiredText,
  today,
} from '../../shared/validation.js';

/**
 * Maternal Health & Prenatal Monitoring module — FR-009, FR-010; NFR-003, BR-005, BR-008.
 * PROVISIONAL fields (OI-05): LMP, EDD, gravida and para are optional and entered by health
 * personnel — the system makes no clinical calculations.
 */

const pregnancyInputSchema = z.object({
  residentId: requiredText('Resident'),
  lmp: optionalDate('Last menstrual period (LMP)'),
  edd: optionalDate('Expected date of delivery (EDD)', { allowFuture: true }),
  gravida: optionalNumber('Gravida', 1, 20),
  para: optionalNumber('Para', 0, 20),
  remarks: optionalText('Remarks', 500),
});

const statusInputSchema = z.object({
  status: oneOf('Pregnancy status', PREGNANCY_STATUSES),
  outcomeDate: optionalDate('Outcome date'),
  remarks: optionalText('Remarks', 500),
});

const visitInputSchema = z.object({
  visitDate: requiredDate('Visit date'),
  gestationWeeks: optionalNumber('Age of gestation (weeks)', 1, 45),
  weightKg: optionalNumber('Weight (kg)', 20, 200),
  bloodPressure: optionalText('Blood pressure', 10).refine(
    (v) => v === '' || /^\d{2,3}\/\d{2,3}$/.test(v),
    'Enter blood pressure as systolic/diastolic, e.g. 110/70.',
  ),
  remarks: optionalText('Remarks', 500),
  nextVisitDate: optionalDate('Next check-up date', { allowFuture: true }),
});

function toItem(p: Pregnancy, residents: Resident[], visits: PrenatalVisit[]): PregnancyListItem {
  const r = residents.find((x) => x.id === p.residentId);
  const own = visits.filter((v) => v.pregnancyId === p.id).sort((a, b) => b.visitDate.localeCompare(a.visitDate));
  const nextVisitDate = own[0]?.nextVisitDate ?? null;
  return {
    ...p,
    residentName: r ? fullName(r) : 'Unknown resident',
    residentAge: r ? ageOn(r.birthDate) : 0,
    residentPurok: r?.purok ?? '',
    visitCount: own.length,
    lastVisitDate: own[0]?.visitDate ?? null,
    nextVisitDate,
    // Scheduling reminder only (not a clinical judgement): the planned check-up date has passed.
    followUpOverdue: p.status === 'ongoing' && !!nextVisitDate && nextVisitDate < today(),
  };
}

export async function listPregnancies(filter: { q?: string; status?: string } = {}): Promise<PregnancyListItem[]> {
  const [rows, residents, visits] = await Promise.all([
    pregnancyRepository.list(),
    residentRepository.list(),
    prenatalVisitRepository.list(),
  ]);
  return rows
    .map((p) => toItem(p, residents, visits))
    .filter((p) => matches(filter.q ?? '', p.residentName, p.residentPurok) && (!filter.status || p.status === filter.status))
    .sort((a, b) => Number(b.status === 'ongoing') - Number(a.status === 'ongoing') || (a.edd ?? '9').localeCompare(b.edd ?? '9'));
}

export async function getPregnancy(id: string): Promise<PregnancyDetail> {
  const p = await pregnancyRepository.get(id);
  if (!p) throw notFound('Pregnancy record');
  const [residents, visits] = await Promise.all([residentRepository.list(), prenatalVisitRepository.list()]);
  return {
    ...toItem(p, residents, visits),
    visits: visits.filter((v) => v.pregnancyId === id).sort((a, b) => b.visitDate.localeCompare(a.visitDate)),
  };
}

function checkDates(input: { lmp: string | null; edd: string | null }) {
  if (input.lmp && input.edd && input.edd <= input.lmp) {
    throw new AppError(400, 'Please correct the highlighted fields.', { edd: 'EDD must be after the LMP.' });
  }
}

/** FR-009: one ongoing pregnancy per active female resident. */
export async function createPregnancy(body: unknown, user: AuthUser): Promise<PregnancyDetail> {
  const input = parseInput(pregnancyInputSchema, body);
  const resident = await residentRepository.get(input.residentId);
  if (!resident) throw new AppError(400, 'Please correct the highlighted fields.', { residentId: 'Select a registered resident.' });
  if (resident.sex !== 'female') throw new AppError(400, 'Please correct the highlighted fields.', { residentId: 'Select a female resident.' });
  if (resident.status !== 'active') throw new AppError(400, `The resident is ${resident.status}; a pregnancy record cannot be added.`);
  checkDates(input);

  const ongoing = (await pregnancyRepository.list()).some((p) => p.residentId === resident.id && p.status === 'ongoing');
  if (ongoing) throw new AppError(409, 'This resident already has an ongoing pregnancy record.');

  const now = nowIso();
  const row: Pregnancy = {
    id: newId('preg'),
    ...input,
    status: 'ongoing',
    outcomeDate: null,
    recordedBy: user.email ?? user.id,
    createdAt: now,
    updatedAt: now,
  };
  await pregnancyRepository.insert(row);
  await activityRepository.record(user, 'Recorded pregnancy', 'pregnancy', row.id, fullName(resident), true);
  return getPregnancy(row.id);
}

export async function updatePregnancy(id: string, body: unknown, user: AuthUser): Promise<PregnancyDetail> {
  const existing = await pregnancyRepository.get(id);
  if (!existing) throw notFound('Pregnancy record');
  const { residentId: _ignored, ...input } = parseInput(pregnancyInputSchema, { ...(body as object), residentId: existing.residentId });
  checkDates(input);

  await pregnancyRepository.update(id, { ...input, updatedAt: nowIso() });
  await activityRepository.record(user, 'Updated pregnancy', 'pregnancy', id, 'Pregnancy details updated', true);
  return getPregnancy(id);
}

export async function changePregnancyStatus(id: string, body: unknown, user: AuthUser): Promise<PregnancyDetail> {
  const existing = await pregnancyRepository.get(id);
  if (!existing) throw notFound('Pregnancy record');
  const input = parseInput(statusInputSchema, body);

  if (input.status === existing.status) throw new AppError(400, `The pregnancy is already marked ${input.status}.`);
  if (input.status !== 'ongoing' && !input.outcomeDate) {
    throw new AppError(400, 'Please correct the highlighted fields.', { outcomeDate: 'Outcome date is required.' });
  }

  await pregnancyRepository.update(id, {
    status: input.status,
    outcomeDate: input.status === 'ongoing' ? null : input.outcomeDate,
    remarks: input.remarks || existing.remarks,
    updatedAt: nowIso(),
  });
  await activityRepository.record(user, `Marked pregnancy ${input.status}`, 'pregnancy', id, 'Pregnancy status updated', true);
  return getPregnancy(id);
}

/** FR-010: record a prenatal check-up for an ongoing pregnancy. */
export async function addPrenatalVisit(pregnancyId: string, body: unknown, user: AuthUser): Promise<PregnancyDetail> {
  const pregnancy = await pregnancyRepository.get(pregnancyId);
  if (!pregnancy) throw notFound('Pregnancy record');
  if (pregnancy.status !== 'ongoing') throw new AppError(400, 'Check-ups can only be added to an ongoing pregnancy.');
  const input = parseInput(visitInputSchema, body);
  if (input.nextVisitDate && input.nextVisitDate <= input.visitDate) {
    throw new AppError(400, 'Please correct the highlighted fields.', { nextVisitDate: 'Next check-up must be after the visit date.' });
  }

  await prenatalVisitRepository.insert({
    id: newId('pv'),
    pregnancyId,
    ...input,
    recordedBy: user.email ?? user.id,
    createdAt: nowIso(),
  });
  await activityRepository.record(user, 'Recorded prenatal check-up', 'pregnancy', pregnancyId, 'Prenatal check-up added', true);
  return getPregnancy(pregnancyId);
}
