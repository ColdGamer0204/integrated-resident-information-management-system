import { Link } from 'react-router-dom';
import { Card, ErrorMessage, Loading, PageHeader, StatCard } from '../../components/ui';
import { formatDateTime } from '../../lib/format';
import { useApi } from '../../lib/hooks';
import { MODULES } from '../../lib/modules';
import type { DashboardSummary } from '../../lib/types';
import { useAuth } from '../auth/AuthProvider';

export function DashboardPage() {
  const { can } = useAuth();
  const { data, loading, error, reload } = useApi<DashboardSummary>('/dashboard');

  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorMessage message={error ?? 'Unable to load the dashboard.'} onRetry={reload} />;
  const r = data.residents;

  return (
    <div>
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            <img src="/assets/irims-logo-192.png" alt="" width={192} height={192} className="h-8 w-8 shrink-0 rounded bg-white" />
            Dashboard
          </span>
        }
        subtitle="Summary of current barangay records"
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Registered residents" value={r.total} note="All statuses" />
        <StatCard label="Active residents" value={r.active} />
        <StatCard label="Households" value={data.households} />
        {data.pregnantResidents !== null ? (
          <StatCard label="Pregnant residents" value={data.pregnantResidents} note="Ongoing pregnancy records" />
        ) : (
          <StatCard label="Without household" value={r.withoutHousehold} note="Active residents" />
        )}
        <StatCard label="Male (active)" value={r.male} />
        <StatCard label="Female (active)" value={r.female} />
        <StatCard label="Deceased" value={r.deceased} note="Records kept" />
        <StatCard label="Transferred" value={r.transferred} note="Records kept" />
      </div>

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <BarChart title="Active residents by age group" rows={data.analytics.byAgeGroup} />
        <BarChart title="Active residents by purok" rows={data.analytics.byPurok} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card title="Recent activity" className="lg:col-span-2">
          {data.recentActivities.length === 0 ? (
            <p className="text-sm text-slate-500">No activity recorded yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.recentActivities.map((a) => (
                <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2.5 text-sm">
                  <span>
                    <span className="font-medium text-slate-900">{a.action}</span>
                    <span className="text-slate-600"> · {a.summary}</span>
                  </span>
                  <span className="text-xs text-slate-500">
                    {a.userEmail} · {formatDateTime(a.at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Quick navigation">
          <ul className="grid gap-2">
            {MODULES.filter((m) => m.path !== '/' && can(m.permission)).map((m) => (
              <li key={m.path}>
                <Link to={m.path} className="block rounded-md border border-slate-200 px-3 py-2 hover:border-brand-600 hover:bg-brand-50">
                  <span className="text-sm font-medium text-brand-700">{m.label}</span>
                  <span className="block text-xs text-slate-500">{m.description}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}

// ponytail: plain CSS bars instead of a chart library; enough for counts and prints cleanly.
function BarChart({ title, rows }: { title: string; rows: { label: string; count: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <Card title={title}>
      {rows.length === 0 ? (
        <p className="text-sm text-slate-500">No active residents yet.</p>
      ) : (
        <ul className="grid gap-2">
          {rows.map((r) => (
            <li key={r.label} className="grid grid-cols-[5.5rem_1fr_2.5rem] items-center gap-2 text-sm">
              <span className="truncate text-slate-600">{r.label}</span>
              <span className="h-4 rounded bg-brand-50" aria-hidden="true">
                <span className="block h-4 rounded bg-brand-600" style={{ width: `${(r.count / max) * 100}%` }} />
              </span>
              <span className="text-right font-medium text-slate-900">{r.count}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
