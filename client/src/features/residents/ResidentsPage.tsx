import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useToast } from '../../components/Toast';
import { Button, DataTable, EmptyState, ErrorMessage, FilterBar, Loading, Modal, PageHeader, Pagination, SelectField, StatusBadge, TextField } from '../../components/ui';
import { withQuery } from '../../lib/api';
import { capitalize } from '../../lib/format';
import { useApi, useDebounced } from '../../lib/hooks';
import { EDUCATION_LEVELS, PUROKS, RESIDENT_STATUSES, SEXES, type Page, type ResidentListItem } from '../../lib/types';

const PAGE_SIZE = 50;
import { useAuth } from '../auth/AuthProvider';
import { ResidentForm } from './ResidentForm';

export function ResidentsPage() {
  const { can } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [purok, setPurok] = useState('');
  const [status, setStatus] = useState('');
  const [sex, setSex] = useState('');
  const [education, setEducation] = useState('');
  const [household, setHousehold] = useState('');
  const [adding, setAdding] = useState(false);
  const [page, setPage] = useState(1);
  const search = useDebounced(q);
  // Filtering and paging happen on the server, so only one page of rows is sent and rendered.
  const filters = { q: search, purok, status, sex, education, household };
  const filterKey = JSON.stringify(filters);
  const [lastKey, setLastKey] = useState(filterKey);
  if (filterKey !== lastKey) {
    setLastKey(filterKey);
    setPage(1); // new search or filter → back to the first page
  }
  const { data, loading, error, reload } = useApi<Page<ResidentListItem>>(withQuery('/residents', { ...filters, page: String(page), pageSize: String(PAGE_SIZE) }));

  return (
    <div>
      <PageHeader
        title="Residents"
        subtitle="Search, register and update resident records. Records are never deleted."
        actions={can('residents:write') && <Button onClick={() => setAdding(true)}>+ Register resident</Button>}
      />

      <FilterBar>
        <TextField label="Search" type="search" placeholder="Name, resident ID, household no." value={q} onChange={setQ} />
        <SelectField label="Purok" placeholder="All puroks" options={PUROKS} value={purok} onChange={setPurok} />
        <SelectField label="Status" placeholder="All statuses" options={RESIDENT_STATUSES} value={status} onChange={setStatus} />
        <SelectField label="Sex" placeholder="All" options={SEXES} value={sex} onChange={setSex} />
        <SelectField label="Education" placeholder="All levels" options={EDUCATION_LEVELS} value={education} onChange={setEducation} />
        <SelectField label="Household" placeholder="Any" options={[{ value: 'none', label: 'Not assigned' }]} value={household} onChange={setHousehold} />
      </FilterBar>

      {error && <ErrorMessage message={error} onRetry={reload} />}
      {loading && !data && <Loading />}
      {data && (
        <>
          <p className="mb-2 text-sm text-slate-500" aria-live="polite">
            {data.total.toLocaleString()} resident{data.total === 1 ? '' : 's'} found
          </p>
          <DataTable
            caption="Residents"
            rows={data.items}
            rowKey={(r) => r.id}
            empty={<EmptyState title="No residents match your search.">Try a different name or clear the filters.</EmptyState>}
            columns={[
              {
                header: 'Name',
                cell: (r) => (
                  <Link to={`/residents/${r.id}`} className="font-medium text-brand-700 hover:underline">
                    {r.lastName}, {r.firstName} {r.middleName ? `${r.middleName[0]}.` : ''} {r.suffix}
                  </Link>
                ),
              },
              { header: 'Resident ID', cell: (r) => <span className="font-mono text-xs">{r.id}</span> },
              { header: 'Sex', cell: (r) => capitalize(r.sex) },
              { header: 'Age', cell: (r) => r.age },
              { header: 'Purok', cell: (r) => r.purok || '—' },
              { header: 'Education', cell: (r) => r.educationalAttainment || <span className="text-slate-400">—</span> },
              { header: 'Household', cell: (r) => r.householdNumber ?? <span className="text-slate-400">Not assigned</span> },
              { header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
            ]}
          />
          <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
        </>
      )}

      <Modal open={adding} title="Register resident" onClose={() => setAdding(false)} wide>
        <ResidentForm
          onCancel={() => setAdding(false)}
          onSaved={(r) => {
            setAdding(false);
            toast(`${r.fullName} was registered.`);
            navigate(`/residents/${r.id}`);
          }}
        />
      </Modal>
    </div>
  );
}
