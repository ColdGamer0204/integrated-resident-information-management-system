import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ResidentPicker } from '../../components/ResidentPicker';
import { useToast } from '../../components/Toast';
import { Button, DataTable, EmptyState, ErrorMessage, FilterBar, FormActions, Loading, Modal, PageHeader, RestrictedNotice, TextAreaField, TextField } from '../../components/ui';
import { withQuery } from '../../lib/api';
import { send } from '../../lib/api';
import { formatDate, todayIso } from '../../lib/format';
import { numOrNull, useApi, useDebounced, useForm } from '../../lib/hooks';
import type { HealthAssessmentListItem } from '../../lib/types';
import { useAuth } from '../auth/AuthProvider';

/** FR-011 Health Assessment — restricted to health roles (server-enforced). */
export function HealthAssessmentPage() {
  const { can } = useAuth();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<HealthAssessmentListItem | 'new' | null>(null);
  const search = useDebounced(q);
  const { data, loading, error, reload } = useApi<HealthAssessmentListItem[]>(withQuery('/health-assessments', { q: search }));
  const canWrite = can('health-assessment:write');

  return (
    <div>
      <PageHeader
        title="Health Assessment"
        subtitle="Resident health assessment records"
        actions={canWrite && <Button onClick={() => setEditing('new')}>+ New assessment</Button>}
      />
      <RestrictedNotice />
      <FilterBar>
        <TextField label="Search" type="search" placeholder="Resident name, purok, findings" className="lg:col-span-2" value={q} onChange={setQ} />
      </FilterBar>

      {error && <ErrorMessage message={error} onRetry={reload} />}
      {loading && !data && <Loading />}
      {data && (
        <DataTable
          caption="Health assessments"
          rows={data}
          rowKey={(a) => a.id}
          empty={<EmptyState title="No health assessments found." />}
          columns={[
            { header: 'Date', cell: (a) => formatDate(a.assessmentDate) },
            { header: 'Resident', cell: (a) => <Link to={`/residents/${a.residentId}`} className="text-brand-700 hover:underline">{a.residentName}</Link> },
            { header: 'Purok', cell: (a) => a.residentPurok || '—' },
            { header: 'Ht / Wt', cell: (a) => `${a.heightCm ?? '—'} cm / ${a.weightKg ?? '—'} kg` },
            { header: 'BP', cell: (a) => a.bloodPressure || '—' },
            { header: 'Findings', cell: (a) => <span className="line-clamp-2 max-w-xs">{a.findings || '—'}</span> },
            { header: '', cell: (a) => <Button variant="ghost" onClick={() => setEditing(a)}>{canWrite ? 'View / edit' : 'View'}</Button> },
          ]}
        />
      )}

      <Modal open={!!editing} title={editing === 'new' ? 'New health assessment' : 'Health assessment'} onClose={() => setEditing(null)} wide>
        {editing && (
          <AssessmentForm
            assessment={editing === 'new' ? undefined : editing}
            readOnly={!canWrite}
            onCancel={() => setEditing(null)}
            onSaved={() => {
              toast(editing === 'new' ? 'Health assessment recorded.' : 'Health assessment updated.');
              setEditing(null);
              reload();
            }}
          />
        )}
      </Modal>
    </div>
  );
}

function AssessmentForm({ assessment: a, readOnly, onSaved, onCancel }: { assessment?: HealthAssessmentListItem; readOnly: boolean; onSaved: () => void; onCancel: () => void }) {
  const { values: v, set, errors, formError, submitting, submit } = useForm({
    residentId: a?.residentId ?? '',
    assessmentDate: a?.assessmentDate ?? todayIso(),
    heightCm: a?.heightCm?.toString() ?? '',
    weightKg: a?.weightKg?.toString() ?? '',
    bloodPressure: a?.bloodPressure ?? '',
    findings: a?.findings ?? '',
    remarks: a?.remarks ?? '',
  });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const body = { ...v, heightCm: numOrNull(v.heightCm), weightKg: numOrNull(v.weightKg) };
    const ok = await submit(() => (a ? send('PUT', `/health-assessments/${a.id}`, body) : send('POST', '/health-assessments', body)));
    if (ok) onSaved();
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <fieldset disabled={readOnly} className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          {a ? (
            <p className="text-sm">
              Resident: <strong>{a.residentName}</strong> · recorded by {a.assessedBy}
            </p>
          ) : (
            <ResidentPicker required filter={{ status: 'active' }} value={v.residentId} onChange={set('residentId')} error={errors.residentId} />
          )}
        </div>
        <TextField label="Assessment date" type="date" required max={todayIso()} value={v.assessmentDate} onChange={set('assessmentDate')} error={errors.assessmentDate} />
        <TextField label="Blood pressure" placeholder="120/80" value={v.bloodPressure} onChange={set('bloodPressure')} error={errors.bloodPressure} />
        <TextField label="Height (cm)" type="number" step="0.1" value={v.heightCm} onChange={set('heightCm')} error={errors.heightCm} />
        <TextField label="Weight (kg)" type="number" step="0.1" value={v.weightKg} onChange={set('weightKg')} error={errors.weightKg} />
        <TextAreaField label="Findings" className="sm:col-span-2" value={v.findings} onChange={set('findings')} error={errors.findings} />
        <TextAreaField label="Remarks" className="sm:col-span-2" value={v.remarks} onChange={set('remarks')} error={errors.remarks} />
      </fieldset>
      <p className="mt-3 text-xs text-slate-500">
        Provisional form: only the resident and date are required until the RHU confirms the Health Assessment Form fields.
      </p>
      {readOnly ? (
        <div className="mt-6 flex justify-end"><Button variant="secondary" onClick={onCancel}>Close</Button></div>
      ) : (
        <FormActions formError={formError} submitting={submitting} submitLabel={a ? 'Save changes' : 'Record assessment'} onCancel={onCancel} />
      )}
    </form>
  );
}
