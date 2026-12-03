import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useToast } from '../../components/Toast';
import { Badge, Button, Card, DataTable, DetailList, EmptyState, ErrorMessage, Loading, Modal, PageHeader, SelectField, StatCard, TextField } from '../../components/ui';
import { capitalize, formatDate, formatDateTime } from '../../lib/format';
import { useApi } from '../../lib/hooks';
import type { DisasterDetail } from '../../lib/types';
import { useAuth } from '../auth/AuthProvider';
import { DisasterForm } from './DisasterForm';

/** FR-008: generated affected household and resident lists, printable. */
export function DisasterDetailPage() {
  const { id = '' } = useParams();
  const { can, user } = useAuth();
  const toast = useToast();
  const { data: d, loading, error, reload, setData } = useApi<DisasterDetail>(`/disasters/${id}`);
  const [editing, setEditing] = useState(false);
  const [view, setView] = useState<'residents' | 'households'>('residents');
  const [q, setQ] = useState('');
  const [purok, setPurok] = useState('');

  const residents = useMemo(
    () =>
      (d?.affectedResidents ?? []).filter(
        (r) => (!q || r.fullName.toLowerCase().includes(q.toLowerCase()) || (r.householdNumber ?? '').toLowerCase().includes(q.toLowerCase())) && (!purok || r.purok === purok),
      ),
    [d, q, purok],
  );

  if (loading && !d) return <Loading />;
  if (error || !d) return <ErrorMessage message={error ?? 'Disaster record not found.'} onRetry={reload} />;
  const puroks = [...new Set(d.affectedHouseholds.map((h) => h.purok))].sort();
  const seniors = d.affectedResidents.filter((r) => r.age >= 60).length;
  const children = d.affectedResidents.filter((r) => r.age < 18).length;
  const pwd = d.affectedResidents.filter((r) => r.isPwd).length;

  return (
    <div>
      <div className="print-only mb-4 border-b pb-2 text-sm">
        <p className="font-bold">Barangay Pangabugan · IRIMS Disaster Listing</p>
        <p>Generated {formatDateTime(d.generatedAt)} by {user?.email}</p>
      </div>
      <PageHeader
        back={<Link to="/disaster-listings" className="text-brand-700 hover:underline">← Disaster Listing</Link>}
        title={d.name}
        subtitle={<span className="inline-flex items-center gap-2"><Badge>{d.type}</Badge> {formatDate(d.dateOccurred)}</span>}
        actions={
          <>
            {can('disaster-listings:write') && <Button variant="secondary" onClick={() => setEditing(true)}>Edit / change households</Button>}
            <Button onClick={() => window.print()}>Print listing</Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <StatCard label="Affected households" value={d.affectedHouseholdCount} />
        <StatCard label="Affected residents" value={d.affectedResidentCount} note="Active members only" />
        <StatCard label="Senior citizens (60+)" value={seniors} />
        <StatCard label="Minors (under 18)" value={children} />
        <StatCard label="PWD" value={pwd} />
      </div>

      <Card title="Details" className="mt-6">
        <DetailList items={[['Description', d.description], ['Affected puroks', puroks.join(', ')], ['Recorded by', d.recordedBy], ['List generated', formatDateTime(d.generatedAt)]]} />
      </Card>

      <div className="no-print mt-6 flex gap-2" role="tablist">
        {(['residents', 'households'] as const).map((t) => (
          <Button key={t} role="tab" aria-selected={view === t} variant={view === t ? 'primary' : 'secondary'} onClick={() => setView(t)}>
            Affected {t}
          </Button>
        ))}
      </div>

      {view === 'residents' ? (
        <div className="mt-4">
          <div className="no-print mb-3 grid gap-3 sm:grid-cols-3">
            <TextField label="Search affected residents" type="search" value={q} onChange={setQ} placeholder="Name or household no." />
            <SelectField label="Purok" placeholder="All affected puroks" options={puroks} value={purok} onChange={setPurok} />
          </div>
          <DataTable
            screenLimit={200}
            caption="Affected residents"
            rows={residents}
            rowKey={(r) => r.id}
            empty={<EmptyState title="No affected residents.">Select affected households to generate the list.</EmptyState>}
            columns={[
              { header: 'Household', cell: (r) => r.householdNumber },
              { header: 'Name', cell: (r) => <Link to={`/residents/${r.id}`} className="text-brand-700 hover:underline">{r.fullName}</Link> },
              { header: 'Relationship', cell: (r) => r.relationshipToHead ?? '—' },
              { header: 'Sex', cell: (r) => capitalize(r.sex) },
              { header: 'Age', cell: (r) => r.age },
              { header: 'Purok', cell: (r) => r.purok },
              { header: 'Contact', cell: (r) => r.contactNumber || '—' },
              { header: 'Notes', cell: (r) => [r.age >= 60 && 'Senior', r.age < 18 && 'Minor', r.isPwd && 'PWD'].filter(Boolean).join(', ') || '—' },
            ]}
          />
        </div>
      ) : (
        <div className="mt-4">
          <DataTable
            screenLimit={200}
            caption="Affected households"
            rows={d.affectedHouseholds}
            rowKey={(h) => h.id}
            empty={<EmptyState title="No affected households selected." />}
            columns={[
              { header: 'Household no.', cell: (h) => <Link to={`/households/${h.id}`} className="text-brand-700 hover:underline">{h.householdNumber}</Link> },
              { header: 'Head', cell: (h) => h.headName ?? '—' },
              { header: 'Purok', cell: (h) => h.purok },
              { header: 'Address', cell: (h) => h.address },
              { header: 'Active members', cell: (h) => h.activeMemberCount },
            ]}
          />
        </div>
      )}

      <Modal open={editing} title="Edit disaster record" onClose={() => setEditing(false)} wide>
        <DisasterForm
          disaster={d}
          onCancel={() => setEditing(false)}
          onSaved={(saved) => {
            setData(saved);
            setEditing(false);
            toast('Disaster record saved and listing regenerated.');
          }}
        />
      </Modal>
    </div>
  );
}
