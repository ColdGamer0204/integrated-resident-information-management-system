import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useToast } from '../../components/Toast';
import { Button, DataTable, EmptyState, ErrorMessage, FilterBar, Loading, Modal, PageHeader, Pagination, SelectField, TextField } from '../../components/ui';
import { withQuery } from '../../lib/api';
import { useApi, useDebounced } from '../../lib/hooks';
import { PUROKS, type HouseholdListItem, type Page } from '../../lib/types';

const PAGE_SIZE = 50;
import { useAuth } from '../auth/AuthProvider';
import { HouseholdForm } from './HouseholdForm';

export function HouseholdsPage() {
  const { can } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [purok, setPurok] = useState('');
  const [adding, setAdding] = useState(false);
  const [page, setPage] = useState(1);
  const search = useDebounced(q);
  const filterKey = JSON.stringify({ search, purok });
  const [lastKey, setLastKey] = useState(filterKey);
  if (filterKey !== lastKey) {
    setLastKey(filterKey);
    setPage(1);
  }
  const { data, loading, error, reload } = useApi<Page<HouseholdListItem>>(withQuery('/households', { q: search, purok, page: String(page), pageSize: String(PAGE_SIZE) }));

  return (
    <div>
      <PageHeader
        title="Households"
        subtitle="Households, their members and household heads"
        actions={can('households:write') && <Button onClick={() => setAdding(true)}>+ Create household</Button>}
      />
      <FilterBar>
        <TextField label="Search" type="search" placeholder="Household ID, name, head, address" className="lg:col-span-2" value={q} onChange={setQ} />
        <SelectField label="Purok" placeholder="All puroks" options={PUROKS} value={purok} onChange={setPurok} />
      </FilterBar>

      {error && <ErrorMessage message={error} onRetry={reload} />}
      {loading && !data && <Loading />}
      {data && (
        <>
        <p className="mb-2 text-sm text-slate-500" aria-live="polite">
          {data.total.toLocaleString()} household{data.total === 1 ? '' : 's'} found
        </p>
        <DataTable
          caption="Households"
          rows={data.items}
          rowKey={(h) => h.id}
          empty={<EmptyState title="No households match your search." />}
          columns={[
            { header: 'Household no.', cell: (h) => <Link to={`/households/${h.id}`} className="font-medium text-brand-700 hover:underline">{h.householdNumber}</Link> },
            { header: 'Household name', cell: (h) => h.householdName || <span className="text-slate-400">—</span> },
            { header: 'Household head', cell: (h) => h.headName ?? <span className="text-slate-400">No current head</span> },
            { header: 'Purok', cell: (h) => h.purok },
            { header: 'Address', cell: (h) => h.address || <span className="text-slate-400">Not set</span> },
            { header: 'Members', cell: (h) => `${h.activeMemberCount} active${h.memberCount > h.activeMemberCount ? ` / ${h.memberCount} total` : ''}` },
          ]}
        />
        <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
        </>
      )}

      <Modal open={adding} title="Create household" onClose={() => setAdding(false)} wide>
        <HouseholdForm
          onCancel={() => setAdding(false)}
          onSaved={(h) => {
            setAdding(false);
            toast(`Household ${h.householdNumber} was created.`);
            navigate(`/households/${h.id}`);
          }}
        />
      </Modal>
    </div>
  );
}
