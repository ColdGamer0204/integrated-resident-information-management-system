import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useToast } from '../../components/Toast';
import { Badge, Button, DataTable, EmptyState, ErrorMessage, FilterBar, Loading, Modal, PageHeader, RestrictedNotice, SelectField, StatCard, StatusBadge, TextField } from '../../components/ui';
import { withQuery } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { useApi, useDebounced } from '../../lib/hooks';
import { PREGNANCY_STATUSES, type PregnancyListItem } from '../../lib/types';
import { useAuth } from '../auth/AuthProvider';
import { PregnancyForm } from './PregnancyForm';

/** FR-009 / FR-010 — pregnant residents and prenatal monitoring (restricted). */
export function MaternalHealthPage() {
  const { can } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('ongoing');
  const [adding, setAdding] = useState(false);
  const search = useDebounced(q);
  const { data, loading, error, reload } = useApi<PregnancyListItem[]>(withQuery('/pregnancies', { q: search, status }));
  const overdue = data?.filter((p) => p.followUpOverdue).length ?? 0;

  return (
    <div>
      <PageHeader
        title="Maternal Health"
        subtitle="Pregnancy records and prenatal check-up monitoring"
        actions={can('maternal-health:write') && <Button onClick={() => setAdding(true)}>+ Record pregnancy</Button>}
      />
      <RestrictedNotice />

      {data && status === 'ongoing' && (
        <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatCard label="Pregnant residents" value={data.length} note="Ongoing records" />
          <StatCard label="Follow-up overdue" value={overdue} tone={overdue ? 'warn' : 'default'} note="Planned check-up date passed" />
          <StatCard label="No check-up yet" value={data.filter((p) => p.visitCount === 0).length} />
        </div>
      )}

      <FilterBar>
        <TextField label="Search" type="search" placeholder="Resident name or purok" className="lg:col-span-2" value={q} onChange={setQ} />
        <SelectField label="Status" placeholder="All" options={PREGNANCY_STATUSES} value={status} onChange={setStatus} />
      </FilterBar>

      {error && <ErrorMessage message={error} onRetry={reload} />}
      {loading && !data && <Loading />}
      {data && (
        <DataTable
          caption="Pregnancy records"
          rows={data}
          rowKey={(p) => p.id}
          empty={<EmptyState title="No pregnancy records found." />}
          columns={[
            { header: 'Resident', cell: (p) => <Link to={`/maternal-health/${p.id}`} className="font-medium text-brand-700 hover:underline">{p.residentName}</Link> },
            { header: 'Age', cell: (p) => p.residentAge },
            { header: 'Purok', cell: (p) => p.residentPurok || '—' },
            { header: 'EDD', cell: (p) => formatDate(p.edd) },
            { header: 'Check-ups', cell: (p) => p.visitCount },
            { header: 'Last check-up', cell: (p) => formatDate(p.lastVisitDate) },
            { header: 'Next check-up', cell: (p) => <span className="inline-flex items-center gap-1">{formatDate(p.nextVisitDate)} {p.followUpOverdue && <Badge tone="overdue">Overdue</Badge>}</span> },
            { header: 'Status', cell: (p) => <StatusBadge status={p.status} /> },
          ]}
        />
      )}

      <Modal open={adding} title="Record pregnancy" onClose={() => setAdding(false)} wide>
        <PregnancyForm
          onCancel={() => setAdding(false)}
          onSaved={(p) => {
            setAdding(false);
            toast(`Pregnancy record created for ${p.residentName}.`);
            navigate(`/maternal-health/${p.id}`);
          }}
        />
      </Modal>
    </div>
  );
}
