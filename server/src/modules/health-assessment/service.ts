import { z } from 'zod';
import { healthAssessmentRepository } from '../../data-access/health-records/index.js';
import { residentRepository } from '../../data-access/resident-household/index.js';
import { activityRepository } from '../../data-access/user-role-audit/index.js';
import type { AuthUser } from '../../request-handler/index.js';
import { AppError, notFound, parseInput } from '../../shared/errors.js';
import { newId, nowIso } from '../../shared/ids.js';
import type { HealthAssessment, HealthAssessmentListItem, Resident } from '../../shared/types.js';
import { fullName, matches, optionalNumber, optionalText, requiredDate, requiredText } from '../../shared/validation.js';

/**
 * Health Assessment module — FR-011; NFR-003, BR-005 (restricted to health roles).
 * PROVISIONAL fields (OI-04): only the resident and assessment date are required. No other
 * medical field is mandatory until the RHU confirms the Health Assessment Form.
 */

const assessmentInputSchema = z.object({
  residentId: requiredText('Resident'),
  assessmentDate: requiredDate('Assessment date'),
  heightCm: optionalNumber('Height (cm)', 20, 250),
  weightKg: optionalNumber('Weight (kg)', 1, 300),
  bloodPressure: optionalText('Blood pressure', 10).refine(
    (v) => v === '' || /^\d{2,3}\/\d{2,3}$/.test(v),
    'Enter blood pressure as systolic/diastolic, e.g. 120/80.',
  ),
  findings: optionalText('Findings', 1000),
  remarks: optionalText('Remarks', 500),
});

const toItem = (a: HealthAssessment, residents: Resident[]): HealthAssessmentListItem => {
  const r = residents.find((x) => x.id === a.residentId);
  return { ...a, residentName: r ? fullName(r) : 'Unknown resident', residentPurok: r?.purok ?? '' };
};

export async function listAssessments(filter: { q?: string; residentId?: string } = {}): Promise<HealthAssessmentListItem[]> {
  const [rows, residents] = await Promise.all([healthAssessmentRepository.list(), residentRepository.list()]);
  return rows
    .map((a) => toItem(a, residents))
    .filter((a) => matches(filter.q ?? '', a.residentName, a.residentPurok, a.findings) && (!filter.residentId || a.residentId === filter.residentId))
    .sort((a, b) => b.assessmentDate.localeCompare(a.assessmentDate));
}

export async function getAssessment(id: string): Promise<HealthAssessmentListItem> {
  const a = await healthAssessmentRepository.get(id);
  if (!a) throw notFound('Health assessment');
  return toItem(a, await residentRepository.list());
}

async function validate(body: unknown) {
  const input = parseInput(assessmentInputSchema, body);
  const resident = await residentRepository.get(input.residentId);
  if (!resident) throw new AppError(400, 'Please correct the highlighted fields.', { residentId: 'Select a registered resident.' });
  if (input.assessmentDate < resident.birthDate) {
    throw new AppError(400, 'Please correct the highlighted fields.', { assessmentDate: 'Assessment date cannot be before the birthdate.' });
  }
  return { input, resident };
}

export async function createAssessment(body: unknown, user: AuthUser) {
  const { input, resident } = await validate(body);

  const now = nowIso();
  const row: HealthAssessment = { id: newId('ha'), ...input, assessedBy: user.email ?? user.id, createdAt: now, updatedAt: now };
  await healthAssessmentRepository.insert(row);
  await activityRepository.record(user, 'Recorded health assessment', 'health-assessment', row.id, fullName(resident), true);
  return getAssessment(row.id);
}

export async function updateAssessment(id: string, body: unknown, user: AuthUser) {
  if (!(await healthAssessmentRepository.get(id))) throw notFound('Health assessment');
  const { input, resident } = await validate(body);

  await healthAssessmentRepository.update(id, { ...input, updatedAt: nowIso() });
  await activityRepository.record(user, 'Updated health assessment', 'health-assessment', id, fullName(resident), true);
  return getAssessment(id);
}
