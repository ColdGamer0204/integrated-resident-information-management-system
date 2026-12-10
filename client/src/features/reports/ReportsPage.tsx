import { useState, type ReactNode } from 'react';
import { Badge, BarChart, Button, Card, DataTable, ErrorMessage, FilterBar, Loading, PageHeader, RestrictedNotice, SelectField, StatCard, StatusBadge, TextField } from '../../components/ui';
import { withQuery } from '../../lib/api';
import { capitalize, formatDate, formatDateTime } from '../../lib/format';
import { useApi, useDebounced } from '../../lib/hooks';
import {
  DISASTER_TYPES,
  PREGNANCY_STATUSES,
  PUROKS,
  RESIDENT_STATUSES,
  SEXES,
  type DisasterDetail,
  type DisasterListItem,
  type HealthAssessmentListItem,
  type HouseholdListItem,
  type Permission,
  type PregnancyListItem,
  type ResidentListItem,
  type YearlyReport as YearlyReportData,
} from '../../lib/types';
import { useAuth } from '../auth/AuthProvider';

/** FR-014 Reports. Health and maternal reports appear only for roles with those permissions (server-enforced). */

interface Report<T, S> {
  generatedAt: string;
  rows: T[];
  summary: S;
}
type Counts = Record<string, number>;

const TABS: { key: string; label: string; permission: Permission }[] = [
  { key: 'residents', label: 'Residents', permission: 'reports:read' },
  { key: 'yearly', label: 'Yearly', permission: 'reports:read' },
  { key: 'households', label: 'Households', permission: 'reports:read' },
  { key: 'disasters', label: 'Disasters', permission: 'disaster-listings:read' },
  { key: 'health', label: 'Health assessments', permission: 'health-assessment:read' },
  { key: 'maternal', label: 'Maternal health', permission: 'maternal-health:read' },
];

export function ReportsPage() {
  const { can } = useAuth();
  const tabs = TABS.filter((t) => can(t.permission));
  const [tab, setTab] = useState(tabs[0]?.key ?? 'residents');

  return (
    <div>
      <PageHeader title="Reports" subtitle="Filter, review and print summaries. Printed reports show the generation date and user." />
      <div className="no-print mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Report type">
        {tabs.map((t) => (
          <Button key={t.key} role="tab" aria-selected={tab === t.key} variant={tab === t.key ? 'primary' : 'secondary'} onClick={() => setTab(t.key)}>
            {t.label}
          </Button>
        ))}
      </div>
      {tab === 'residents' && <ResidentReport />}
      {tab === 'yearly' && <YearlyReport />}
      {tab === 'households' && <HouseholdReport />}
      {tab === 'disasters' && <DisasterReport />}
      {tab === 'health' && <HealthReport />}
      {tab === 'maternal' && <MaternalReport />}
    </div>
  );
}

/** Print header + Print button + summary cards + table. */
// ponytail: on-screen preview limit for large reports; printing always renders every row.
const REPORT_SCREEN_ROWS = 200;

function ReportFrame({ title, filters, generatedAt, summary, children }: { title: string; filters: string; generatedAt?: string; summary: ReactNode; children: ReactNode }) {
  const { user } = useAuth();
  return (
    <section aria-label={title}>
      <div className="print-only mb-4 border-b border-slate-400 pb-2 text-sm">
        <p className="text-base font-bold">Barangay Pangabugan · IRIMS</p>
        <p className="font-semibold">{title}</p>
        <p>Filters: {filters || 'None'}</p>
        <p>
          Generated {generatedAt ? formatDateTime(generatedAt) : ''} by {user?.email}
        </p>
      </div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-500">
          <span className="font-semibold text-slate-800">{title}</span> · generated {generatedAt ? formatDateTime(generatedAt) : '…'}
        </p>
        <Button variant="secondary" className="no-print" onClick={() => window.print()}>
          Print report
        </Button>
      </div>
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">{summary}</div>
      {children}
    </section>
  );
}

const describe = (f: Record<string, string>) =>
  Object.entries(f)
    .filter(([, v]) => v)
    .map(([k, v]) => `${capitalize(k)}: ${capitalize(v)}`)
    .join(' · ');

const countsText = (c: Counts) =>
  Object.entries(c)
    .map(([k, n]) => `${capitalize(k)} ${n}`)
    .join(' · ');

function State({ loading, error, reload, hasData }: { loading: boolean; error: string | null; reload: () => void; hasData: boolean }) {
  if (error) return <ErrorMessage message={error} onRetry={reload} />;
  if (loading && !hasData) return <Loading label="Generating report…" />;
  return null;
}

function ResidentReport() {
  const [q, setQ] = useState('');
  const [purok, setPurok] = useState('');
  const [status, setStatus] = useState('active');
  const [sex, setSex] = useState('');
  const search = useDebounced(q);
  const { data, loading, error, reload } = useApi<Report<ResidentListItem, { total: number; bySex: Counts; byStatus: Counts; byPurok: Counts }>>(
    withQuery('/reports/residents', { q: search, purok, status, sex }),
  );
  return (
    <>
      <FilterBar>
        <TextField label="Search" type="search" value={q} onChange={setQ} placeholder="Name, household, address" />
        <SelectField label="Purok" placeholder="All puroks" options={PUROKS} value={purok} onChange={setPurok} />
        <SelectField label="Status" placeholder="All statuses" options={RESIDENT_STATUSES} value={status} onChange={setStatus} />
        <SelectField label="Sex" placeholder="All" options={SEXES} value={sex} onChange={setSex} />
      </FilterBar>
      <State loading={loading} error={error} reload={reload} hasData={!!data} />
      {data && (
        <ReportFrame
          title="Resident report"
          filters={describe({ search: q, purok, status, sex })}
          generatedAt={data.generatedAt}
          summary={
            <>
              <StatCard label="Residents" value={data.summary.total} />
              <StatCard label="By sex" value={<span className="text-base">{countsText(data.summary.bySex) || '—'}</span>} />
              <StatCard label="By status" value={<span className="text-base">{countsText(data.summary.byStatus) || '—'}</span>} />
              <StatCard label="Puroks" value={Object.keys(data.summary.byPurok).length} note={countsText(data.summary.byPurok)} />
            </>
          }
        >
          <DataTable
            screenLimit={REPORT_SCREEN_ROWS}
            caption="Resident report"
            rows={data.rows}
            rowKey={(r) => r.id}
            columns={[
              { header: 'Name', cell: (r) => `${r.lastName}, ${r.firstName} ${r.middleName ? `${r.middleName[0]}.` : ''} ${r.suffix}` },
              { header: 'Sex', cell: (r) => capitalize(r.sex) },
              { header: 'Age', cell: (r) => r.age },
              { header: 'Birthdate', cell: (r) => formatDate(r.birthDate) },
              { header: 'Purok', cell: (r) => r.purok || '—' },
              { header: 'Household', cell: (r) => r.householdNumber ?? '—' },
              { header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
            ]}
          />
        </ReportFrame>
      )}
    </>
  );
}

/** Residents added per year, with an analysis. Choosing a year narrows the analysis and the list to it. */
function YearlyReport() {
  const [year, setYear] = useState('');
  const { data, loading, error, reload } = useApi<YearlyReportData>(withQuery('/reports/yearly', { year }));
  const years = data?.years ?? [];
  const selected = years.find((y) => String(y.year) === year);
  const sum = (key: 'added' | 'deceased' | 'transferredOut') => (selected ? selected[key] : years.reduce((n, y) => n + y[key], 0));
  const newestFirst = [...years].reverse();
  return (
    <>
      <FilterBar>
        <SelectField label="Year" placeholder="All years" options={newestFirst.map((y) => ({ value: String(y.year), label: String(y.year) }))} value={year} onChange={setYear} />
      </FilterBar>
      <State loading={loading} error={error} reload={reload} hasData={!!data} />
      {data && (
        <ReportFrame
          title={`Yearly resident report${year ? `: ${year}` : ''}`}
          filters={describe({ year })}
          generatedAt={data.generatedAt}
          summary={
            <>
              <StatCard label="Residents added" value={sum('added')} note={year || 'All years'} />
              <StatCard label="Deaths" value={sum('deceased')} />
              <StatCard label="Transferred out" value={sum('transferredOut')} />
              <StatCard label="Active residents" value={(selected ?? years[years.length - 1])?.activeAtEnd ?? 0} note={selected && selected !== newestFirst[0] ? `End of ${year}` : 'As of today'} />
            </>
          }
        >
          <div className="mb-4 grid gap-4 lg:grid-cols-2">
            <BarChart title="Residents added per year" rows={years.map((y) => ({ label: String(y.year), count: y.added }))} empty="No residents yet." />
            <Card title={`Analysis${year ? `: ${year}` : ''}`}>
              {data.analysis.length ? (
                <ul className="list-disc space-y-2 pl-5 text-sm text-slate-700">
                  {data.analysis.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-500">The analysis appears once residents are added.</p>
              )}
            </Card>
          </div>
          <div className="mb-4">
            <DataTable
              caption="Totals per year"
              rows={selected ? [selected] : newestFirst}
              rowKey={(y) => String(y.year)}
              columns={[
                { header: 'Year', cell: (y) => y.year },
                { header: 'Added', cell: (y) => y.added },
                { header: 'Newborn', cell: (y) => y.newborn },
                { header: 'Transferred in', cell: (y) => y.transferredIn },
                { header: 'Existing', cell: (y) => y.existing },
                { header: 'Deaths', cell: (y) => y.deceased },
                { header: 'Transferred out', cell: (y) => y.transferredOut },
                { header: 'Active at year end', cell: (y) => y.activeAtEnd },
              ]}
            />
          </div>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-600">Residents added{year ? ` in ${year}` : ''}</h2>
          <DataTable
            screenLimit={REPORT_SCREEN_ROWS}
            caption="Residents added"
            rows={data.rows}
            rowKey={(r) => r.id}
            columns={[
              { header: 'Date registered', cell: (r) => formatDate(r.registeredOn) },
              { header: 'Name', cell: (r) => r.fullName },
              { header: 'Sex', cell: (r) => capitalize(r.sex) },
              { header: 'Age', cell: (r) => r.age },
              { header: 'Purok', cell: (r) => r.purok || '—' },
              { header: 'Household', cell: (r) => r.householdNumber ?? '—' },
              { header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
            ]}
          />
        </ReportFrame>
      )}
    </>
  );
}

function HouseholdReport() {
  const [q, setQ] = useState('');
  const [purok, setPurok] = useState('');
  const search = useDebounced(q);
  const { data, loading, error, reload } = useApi<Report<HouseholdListItem, { total: number; activeMembers: number; byPurok: Counts }>>(
    withQuery('/reports/households', { q: search, purok }),
  );
  return (
    <>
      <FilterBar>
        <TextField label="Search" type="search" value={q} onChange={setQ} placeholder="Household no., head, address" />
        <SelectField label="Purok" placeholder="All puroks" options={PUROKS} value={purok} onChange={setPurok} />
      </FilterBar>
      <State loading={loading} error={error} reload={reload} hasData={!!data} />
      {data && (
        <ReportFrame
          title="Household report"
          filters={describe({ search: q, purok })}
          generatedAt={data.generatedAt}
          summary={
            <>
              <StatCard label="Households" value={data.summary.total} />
              <StatCard label="Active members" value={data.summary.activeMembers} />
              <StatCard label="Avg. members / household" value={data.summary.total ? (data.summary.activeMembers / data.summary.total).toFixed(1) : '0'} />
              <StatCard label="Puroks" value={Object.keys(data.summary.byPurok).length} note={countsText(data.summary.byPurok)} />
            </>
          }
        >
          <DataTable
            screenLimit={REPORT_SCREEN_ROWS}
            caption="Household report"
            rows={data.rows}
            rowKey={(h) => h.id}
            columns={[
              { header: 'Household no.', cell: (h) => h.householdNumber },
              { header: 'Head', cell: (h) => h.headName ?? '—' },
              { header: 'Purok', cell: (h) => h.purok },
              { header: 'Address', cell: (h) => h.address },
              { header: 'Residency', cell: (h) => h.residencyType || '—' },
              { header: 'Active members', cell: (h) => h.activeMemberCount },
            ]}
          />
        </ReportFrame>
      )}
    </>
  );
}

function DisasterReport() {
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [id, setId] = useState('');
  const search = useDebounced(q);
  const list = useApi<Report<DisasterListItem, { total: number; byType: Counts }>>(withQuery('/reports/disasters', { q: search, type }));
  const detail = useApi<DisasterDetail>(id ? withQuery('/reports/disasters', { id }) : null);
  const d = id ? detail.data : null;

  return (
    <>
      <FilterBar>
        <TextField label="Search" type="search" value={q} onChange={setQ} placeholder="Disaster name" />
        <SelectField label="Type" placeholder="All types" options={DISASTER_TYPES.map((x) => ({ value: x, label: x }))} value={type} onChange={setType} />
        <SelectField
          label="Affected-resident listing for"
          className="lg:col-span-2"
          placeholder="— Summary of all disasters —"
          options={(list.data?.rows ?? []).map((x) => ({ value: x.id, label: `${x.name} (${formatDate(x.dateOccurred)})` }))}
          value={id}
          onChange={setId}
        />
      </FilterBar>
      {id ? (
        <>
          <State loading={detail.loading} error={detail.error} reload={detail.reload} hasData={!!d} />
          {d && (
            <ReportFrame
              title={`Disaster listing: ${d.name}`}
              filters={`${d.type} · ${formatDate(d.dateOccurred)}`}
              generatedAt={d.generatedAt}
              summary={
                <>
                  <StatCard label="Affected households" value={d.affectedHouseholdCount} />
                  <StatCard label="Affected residents" value={d.affectedResidentCount} />
                  <StatCard label="Senior citizens (60+)" value={d.affectedResidents.filter((r) => r.age >= 60).length} />
                  <StatCard label="Minors (under 18)" value={d.affectedResidents.filter((r) => r.age < 18).length} />
                </>
              }
            >
              <DataTable
                screenLimit={REPORT_SCREEN_ROWS}
                caption="Affected residents"
                rows={d.affectedResidents}
                rowKey={(r) => r.id}
                columns={[
                  { header: 'Household', cell: (r) => r.householdNumber },
                  { header: 'Name', cell: (r) => r.fullName },
                  { header: 'Relationship', cell: (r) => r.relationshipToHead ?? '—' },
                  { header: 'Sex', cell: (r) => capitalize(r.sex) },
                  { header: 'Age', cell: (r) => r.age },
                  { header: 'Purok', cell: (r) => r.purok },
                  { header: 'Contact', cell: (r) => r.contactNumber || '—' },
                ]}
              />
            </ReportFrame>
          )}
        </>
      ) : (
        <>
          <State loading={list.loading} error={list.error} reload={list.reload} hasData={!!list.data} />
          {list.data && (
            <ReportFrame
              title="Disaster summary"
              filters={describe({ search: q, type })}
              generatedAt={list.data.generatedAt}
              summary={
                <>
                  <StatCard label="Disaster records" value={list.data.summary.total} />
                  <StatCard label="By type" value={<span className="text-base">{countsText(list.data.summary.byType) || '—'}</span>} />
                  <StatCard label="Residents affected (sum)" value={list.data.rows.reduce((n, x) => n + x.affectedResidentCount, 0)} note="May count a resident more than once" />
                </>
              }
            >
              <DataTable
                screenLimit={REPORT_SCREEN_ROWS}
                caption="Disaster summary"
                rows={list.data.rows}
                rowKey={(x) => x.id}
                columns={[
                  { header: 'Disaster / event', cell: (x) => x.name },
                  { header: 'Type', cell: (x) => <Badge>{x.type}</Badge> },
                  { header: 'Date', cell: (x) => formatDate(x.dateOccurred) },
                  { header: 'Households', cell: (x) => x.affectedHouseholdCount },
                  { header: 'Residents', cell: (x) => x.affectedResidentCount },
                ]}
              />
            </ReportFrame>
          )}
        </>
      )}
    </>
  );
}

function HealthReport() {
  const [q, setQ] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const search = useDebounced(q);
  const { data, loading, error, reload } = useApi<Report<HealthAssessmentListItem, { total: number; residents: number }>>(
    withQuery('/reports/health-assessments', { q: search, from, to }),
  );
  return (
    <>
      <RestrictedNotice />
      <FilterBar>
        <TextField label="Search" type="search" value={q} onChange={setQ} placeholder="Resident, purok, findings" />
        <TextField label="From" type="date" value={from} onChange={setFrom} />
        <TextField label="To" type="date" value={to} onChange={setTo} />
      </FilterBar>
      <State loading={loading} error={error} reload={reload} hasData={!!data} />
      {data && (
        <ReportFrame
          title="Health assessment report (restricted)"
          filters={describe({ search: q, from, to })}
          generatedAt={data.generatedAt}
          summary={
            <>
              <StatCard label="Assessments" value={data.summary.total} />
              <StatCard label="Residents assessed" value={data.summary.residents} />
            </>
          }
        >
          <DataTable
            screenLimit={REPORT_SCREEN_ROWS}
            caption="Health assessments"
            rows={data.rows}
            rowKey={(a) => a.id}
            columns={[
              { header: 'Date', cell: (a) => formatDate(a.assessmentDate) },
              { header: 'Resident', cell: (a) => a.residentName },
              { header: 'Purok', cell: (a) => a.residentPurok || '—' },
              { header: 'Ht / Wt', cell: (a) => `${a.heightCm ?? '—'} / ${a.weightKg ?? '—'}` },
              { header: 'BP', cell: (a) => a.bloodPressure || '—' },
              { header: 'Findings', cell: (a) => a.findings || '—' },
              { header: 'Assessed by', cell: (a) => a.assessedBy },
            ]}
          />
        </ReportFrame>
      )}
    </>
  );
}

function MaternalReport() {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('ongoing');
  const search = useDebounced(q);
  const { data, loading, error, reload } = useApi<Report<PregnancyListItem, { total: number; byStatus: Counts; overdueFollowUps: number }>>(
    withQuery('/reports/maternal-health', { q: search, status }),
  );
  return (
    <>
      <RestrictedNotice />
      <FilterBar>
        <TextField label="Search" type="search" value={q} onChange={setQ} placeholder="Resident or purok" />
        <SelectField label="Status" placeholder="All" options={PREGNANCY_STATUSES} value={status} onChange={setStatus} />
      </FilterBar>
      <State loading={loading} error={error} reload={reload} hasData={!!data} />
      {data && (
        <ReportFrame
          title="Maternal health report (restricted)"
          filters={describe({ search: q, status })}
          generatedAt={data.generatedAt}
          summary={
            <>
              <StatCard label="Pregnancy records" value={data.summary.total} />
              <StatCard label="Follow-up overdue" value={data.summary.overdueFollowUps} tone={data.summary.overdueFollowUps ? 'warn' : 'default'} />
              <StatCard label="By status" value={<span className="text-base">{countsText(data.summary.byStatus) || '—'}</span>} />
            </>
          }
        >
          <DataTable
            screenLimit={REPORT_SCREEN_ROWS}
            caption="Pregnancy records"
            rows={data.rows}
            rowKey={(p) => p.id}
            columns={[
              { header: 'Resident', cell: (p) => p.residentName },
              { header: 'Age', cell: (p) => p.residentAge },
              { header: 'Purok', cell: (p) => p.residentPurok || '—' },
              { header: 'EDD', cell: (p) => formatDate(p.edd) },
              { header: 'Check-ups', cell: (p) => p.visitCount },
              { header: 'Next check-up', cell: (p) => <>{formatDate(p.nextVisitDate)} {p.followUpOverdue && <Badge tone="overdue">Overdue</Badge>}</> },
              { header: 'Status', cell: (p) => <StatusBadge status={p.status} /> },
            ]}
          />
        </ReportFrame>
      )}
    </>
  );
}
