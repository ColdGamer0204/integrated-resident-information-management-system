import { Router } from 'express';
import { statusHistoryRepository } from '../../data-access/resident-household/index.js';
import { activityRepository } from '../../data-access/user-role-audit/index.js';
import { requirePermission } from '../../request-handler/index.js';
import { nowIso } from '../../shared/ids.js';
import { hasPermission } from '../../shared/permissions.js';
import type { DashboardSummary } from '../../shared/types.js';
import { ageOn, queryParam, today } from '../../shared/validation.js';
import { getDisaster, listDisasters } from '../disaster-listings/service.js';
import { listHouseholds } from '../households/service.js';
import { listAssessments } from '../health-assessment/service.js';
import { listPregnancies } from '../maternal-health/service.js';
import { listResidents } from '../residents/service.js';
import { buildYearlyReport } from './yearly.js';

/**
 * Reporting module — FR-014 and the dashboard overview.
 * Builds reports from the other modules' services; health and maternal reports need their own
 * health permissions in addition to reports:read (NFR-003, BR-008).
 */

const count = <T>(rows: T[], key: (r: T) => string) =>
  rows.reduce<Record<string, number>>((acc, r) => ((acc[key(r) || 'Not set'] = (acc[key(r) || 'Not set'] ?? 0) + 1), acc), {});

// Age groups used in barangay profiling; 60+ are senior citizens (RA 9994).
const AGE_GROUPS: [string, number, number][] = [
  ['0-5', 0, 5],
  ['6-12', 6, 12],
  ['13-17', 13, 17],
  ['18-59', 18, 59],
  ['60+', 60, Infinity],
];

export const dashboardRouter = Router();

dashboardRouter.get('/', async (req, res) => {
  const role = req.user!.role;
  const canSeeHealth = hasPermission(role, 'health-assessment:read') || hasPermission(role, 'maternal-health:read');
  const [residents, households, disasters, activities] = await Promise.all([
    listResidents(),
    listHouseholds(),
    hasPermission(role, 'disaster-listings:read') ? listDisasters() : Promise.resolve([]),
    activityRepository.list(),
  ]);
  const active = residents.filter((r) => r.status === 'active');
  const ages = active.map((r) => ageOn(r.birthDate));
  const summary: DashboardSummary = {
    residents: {
      total: residents.length,
      active: residents.filter((r) => r.status === 'active').length,
      deceased: residents.filter((r) => r.status === 'deceased').length,
      transferred: residents.filter((r) => r.status === 'transferred-out').length,
      male: residents.filter((r) => r.status === 'active' && r.sex === 'male').length,
      female: residents.filter((r) => r.status === 'active' && r.sex === 'female').length,
      withoutHousehold: residents.filter((r) => r.status === 'active' && !r.householdId).length,
    },
    analytics: {
      byAgeGroup: AGE_GROUPS.map(([label, min, max]) => ({ label, count: ages.filter((a) => a >= min && a <= max).length })),
      byPurok: Object.entries(count(active, (r) => r.purok))
        .map(([label, n]) => ({ label, count: n }))
        .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true })),
    },
    households: households.length,
    disasters: disasters.length,
    pregnantResidents: hasPermission(role, 'maternal-health:read')
      ? (await listPregnancies({ status: 'ongoing' })).length
      : null,
    // Health-related activity is hidden from roles without health access (NFR-003).
    recentActivities: activities
      .filter((a) => canSeeHealth || !a.sensitive)
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 10),
  };
  res.json(summary);
});

export const reportsRouter = Router();

reportsRouter.get('/residents', async (req, res) => {
  const filter = {
    q: queryParam(req.query.q),
    purok: queryParam(req.query.purok),
    status: queryParam(req.query.status),
    sex: queryParam(req.query.sex),
  };
  const rows = await listResidents(filter);
  res.json({
    generatedAt: nowIso(),
    rows,
    summary: { total: rows.length, bySex: count(rows, (r) => r.sex), byStatus: count(rows, (r) => r.status), byPurok: count(rows, (r) => r.purok) },
  });
});

/** Residents added per year with an analysis; `?year=2024` narrows the list and analysis to one year. */
reportsRouter.get('/yearly', async (req, res) => {
  const [residents, history] = await Promise.all([listResidents(), statusHistoryRepository.list()]);
  res.json({ generatedAt: nowIso(), ...buildYearlyReport(residents, history, today(), Number(queryParam(req.query.year)) || undefined) });
});

reportsRouter.get('/households', async (req, res) => {
  const rows = await listHouseholds({ q: queryParam(req.query.q), purok: queryParam(req.query.purok) });
  res.json({
    generatedAt: nowIso(),
    rows,
    summary: {
      total: rows.length,
      activeMembers: rows.reduce((n, h) => n + h.activeMemberCount, 0),
      byPurok: count(rows, (h) => h.purok),
    },
  });
});

reportsRouter.get('/disasters', requirePermission('disaster-listings:read'), async (req, res) => {
  const id = queryParam(req.query.id);
  if (id) return res.json(await getDisaster(id));
  const rows = await listDisasters({ q: queryParam(req.query.q), type: queryParam(req.query.type) });
  res.json({ generatedAt: nowIso(), rows, summary: { total: rows.length, byType: count(rows, (d) => d.type) } });
});

reportsRouter.get('/health-assessments', requirePermission('health-assessment:read'), async (req, res) => {
  const from = queryParam(req.query.from);
  const to = queryParam(req.query.to);
  const rows = (await listAssessments({ q: queryParam(req.query.q) })).filter(
    (a) => (!from || a.assessmentDate >= from) && (!to || a.assessmentDate <= to),
  );
  res.json({ generatedAt: nowIso(), rows, summary: { total: rows.length, residents: new Set(rows.map((r) => r.residentId)).size } });
});

reportsRouter.get('/maternal-health', requirePermission('maternal-health:read'), async (req, res) => {
  const rows = await listPregnancies({ q: queryParam(req.query.q), status: queryParam(req.query.status) });
  res.json({
    generatedAt: nowIso(),
    rows,
    summary: { total: rows.length, byStatus: count(rows, (p) => p.status), overdueFollowUps: rows.filter((p) => p.followUpOverdue).length },
  });
});
