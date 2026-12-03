import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useToast } from '../../components/Toast';
import { Badge, Button, DataTable, EmptyState, ErrorMessage, FilterBar, Loading, Modal, PageHeader, SelectField, TextField } from '../../components/ui';
import { withQuery } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { useApi, useDebounced } from '../../lib/hooks';
import { DISASTER_TYPES, type DisasterListItem } from '../../lib/types';
import { useAuth } from '../auth/AuthProvider';
import { DisasterForm } from './DisasterForm';

export function DisastersPage() {
  const { can } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [adding, setAdding] = useState(false);
  const search = useDebounced(q);
  const { data, loading, error, reload } = useApi<DisasterListItem[]>(withQuery('/disasters', { q: search, type }));

  return (
    <div>
      <PageHeader
        title="Disaster Listing"
        subtitle="Disaster and calamity records with affected households and residents (from current household membership)"
        actions={can('disaster-listings:write') && <Button onClick={() => setAdding(true)}>+ Record disaster</Button>}
      />
      <FilterBar>
        <TextField label="Search" type="search" placeholder="Name or description" className="lg:col-span-2" value={q} onChange={setQ} />
        <SelectField label="Type" placeholder="All types" options={DISASTER_TYPES.map((x) => ({ value: x, label: x }))} value={type} onChange={setType} />
      </FilterBar>

      {error && <ErrorMessage message={error} onRetry={reload} />}
      {loading && !data && <Loading />}
      {data && (
        <DataTable
          caption="Disaster records"
          rows={data}
          rowKey={(d) => d.id}
          empty={<EmptyState title="No disaster records found." />}
          columns={[
            { header: 'Disaster / event', cell: (d) => <Link to={`/disaster-listings/${d.id}`} className="font-medium text-brand-700 hover:underline">{d.name}</Link> },
            { header: 'Type', cell: (d) => <Badge>{d.type}</Badge> },
            { header: 'Date', cell: (d) => formatDate(d.dateOccurred) },
            { header: 'Affected households', cell: (d) => d.affectedHouseholdCount },
            { header: 'Affected residents', cell: (d) => d.affectedResidentCount },
          ]}
        />
      )}

      <Modal open={adding} title="Record disaster" onClose={() => setAdding(false)} wide>
        <DisasterForm
          onCancel={() => setAdding(false)}
          onSaved={(d) => {
            setAdding(false);
            toast(`Disaster record saved: ${d.affectedResidentCount} affected residents listed.`);
            navigate(`/disaster-listings/${d.id}`);
          }}
        />
      </Modal>
    </div>
  );
}
