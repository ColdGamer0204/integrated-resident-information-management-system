import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useToast } from '../../components/Toast';
import { Badge, Button, Card, DataTable, DetailList, EmptyState, ErrorMessage, FormActions, Loading, Modal, PageHeader, RestrictedNotice, SelectField, StatusBadge, TextAreaField, TextField } from '../../components/ui';
import { send } from '../../lib/api';
import { formatDate, todayIso } from '../../lib/format';
import { numOrNull, useApi, useForm } from '../../lib/hooks';
import { PREGNANCY_STATUSES, type PregnancyDetail } from '../../lib/types';
import { useAuth } from '../auth/AuthProvider';
import { PregnancyForm } from './PregnancyForm';

export function PregnancyDetailPage() {
  const { id = '' } = useParams();
  const { can } = useAuth();
  const toast = useToast();
  const { data: p, loading, error, reload, setData } = useApi<PregnancyDetail>(`/pregnancies/${id}`);
  const [modal, setModal] = useState<'edit' | 'status' | 'visit' | null>(null);

  if (loading && !p) return <Loading />;
  if (error || !p) return <ErrorMessage message={error ?? 'Pregnancy record not found.'} onRetry={reload} />;
  const canWrite = can('maternal-health:write');
  const done = (msg: string) => (saved: PregnancyDetail) => {
    setData(saved);
    setModal(null);
    toast(msg);
  };

  return (
    <div>
      <PageHeader
        back={<Link to="/maternal-health" className="text-brand-700 hover:underline">← Maternal Health</Link>}
        title={p.residentName}
        subtitle={<span className="inline-flex items-center gap-2">Pregnancy record · <StatusBadge status={p.status} /> {p.followUpOverdue && <Badge tone="overdue">Follow-up overdue</Badge>}</span>}
        actions={
          canWrite && (
            <>
              <Button variant="secondary" onClick={() => setModal('edit')}>Edit details</Button>
              <Button variant="secondary" onClick={() => setModal('status')}>Update status</Button>
              <Button onClick={() => setModal('visit')} disabled={p.status !== 'ongoing'}>+ Add check-up</Button>
            </>
          )
        }
      />
      <RestrictedNotice />

      <Card title="Pregnancy information">
        <DetailList
          items={[
            ['Resident', <Link to={`/residents/${p.residentId}`} className="text-brand-700 hover:underline">{p.residentName}</Link>],
            ['Age', `${p.residentAge} yrs`],
            ['Purok', p.residentPurok],
            ['LMP', formatDate(p.lmp)],
            ['EDD', formatDate(p.edd)],
            ['Gravida / Para', `G${p.gravida ?? '—'} P${p.para ?? '—'}`],
            ['Check-ups recorded', p.visitCount],
            ['Next check-up', formatDate(p.nextVisitDate)],
            ['Outcome date', p.outcomeDate ? formatDate(p.outcomeDate) : ''],
            ['Remarks', p.remarks],
          ]}
        />
      </Card>

      <Card title="Prenatal check-ups" className="mt-6">
        <DataTable
          caption="Prenatal check-ups"
          rows={p.visits}
          rowKey={(v) => v.id}
          empty={<EmptyState title="No prenatal check-ups recorded yet." />}
          columns={[
            { header: 'Visit date', cell: (v) => formatDate(v.visitDate) },
            { header: 'AOG (weeks)', cell: (v) => v.gestationWeeks ?? '—' },
            { header: 'Weight (kg)', cell: (v) => v.weightKg ?? '—' },
            { header: 'BP', cell: (v) => v.bloodPressure || '—' },
            { header: 'Remarks', cell: (v) => v.remarks || '—' },
            { header: 'Next check-up', cell: (v) => formatDate(v.nextVisitDate) },
            { header: 'Recorded by', cell: (v) => <span className="text-xs">{v.recordedBy}</span> },
          ]}
        />
      </Card>

      <Modal open={modal === 'edit'} title="Edit pregnancy details" onClose={() => setModal(null)} wide>
        <PregnancyForm pregnancy={p} onCancel={() => setModal(null)} onSaved={done('Pregnancy details saved.')} />
      </Modal>
      <Modal open={modal === 'status'} title="Update pregnancy status" onClose={() => setModal(null)}>
        <StatusForm pregnancy={p} onCancel={() => setModal(null)} onSaved={done('Pregnancy status updated.')} />
      </Modal>
      <Modal open={modal === 'visit'} title="Add prenatal check-up" onClose={() => setModal(null)} wide>
        <VisitForm pregnancyId={p.id} onCancel={() => setModal(null)} onSaved={done('Prenatal check-up recorded.')} />
      </Modal>
    </div>
  );
}

function StatusForm({ pregnancy, onSaved, onCancel }: { pregnancy: PregnancyDetail; onSaved: (p: PregnancyDetail) => void; onCancel: () => void }) {
  const { values: v, set, errors, formError, submitting, submit } = useForm({ status: '', outcomeDate: todayIso(), remarks: '' });
  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const saved = await submit(() => send<PregnancyDetail>('POST', `/pregnancies/${pregnancy.id}/status`, { ...v, outcomeDate: v.status === 'ongoing' ? null : v.outcomeDate || null }));
    if (saved) onSaved(saved);
  }
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <SelectField
        label="New status"
        required
        placeholder="Select…"
        options={PREGNANCY_STATUSES.filter((s) => s !== pregnancy.status).map((s) => ({ value: s, label: s === 'closed' ? 'Closed (other outcome)' : s[0].toUpperCase() + s.slice(1) }))}
        value={v.status}
        onChange={set('status')}
        error={errors.status}
      />
      {v.status !== 'ongoing' && (
        <TextField label="Outcome date" type="date" required max={todayIso()} value={v.outcomeDate} onChange={set('outcomeDate')} error={errors.outcomeDate} />
      )}
      <TextAreaField label="Remarks" value={v.remarks} onChange={set('remarks')} error={errors.remarks} hint="If a newborn was delivered, register the baby in Residents and add them to the household." />
      <FormActions formError={formError} submitting={submitting} submitLabel="Save status" onCancel={onCancel} />
    </form>
  );
}

function VisitForm({ pregnancyId, onSaved, onCancel }: { pregnancyId: string; onSaved: (p: PregnancyDetail) => void; onCancel: () => void }) {
  const { values: v, set, errors, formError, submitting, submit } = useForm({
    visitDate: todayIso(),
    gestationWeeks: '',
    weightKg: '',
    bloodPressure: '',
    remarks: '',
    nextVisitDate: '',
  });
  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const body = { ...v, gestationWeeks: numOrNull(v.gestationWeeks), weightKg: numOrNull(v.weightKg), nextVisitDate: v.nextVisitDate || null };
    const saved = await submit(() => send<PregnancyDetail>('POST', `/pregnancies/${pregnancyId}/visits`, body));
    if (saved) onSaved(saved);
  }
  return (
    <form onSubmit={onSubmit} noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Visit date" type="date" required max={todayIso()} value={v.visitDate} onChange={set('visitDate')} error={errors.visitDate} />
        <TextField label="Age of gestation (weeks)" type="number" min={1} max={45} value={v.gestationWeeks} onChange={set('gestationWeeks')} error={errors.gestationWeeks} />
        <TextField label="Weight (kg)" type="number" step="0.1" value={v.weightKg} onChange={set('weightKg')} error={errors.weightKg} />
        <TextField label="Blood pressure" placeholder="110/70" value={v.bloodPressure} onChange={set('bloodPressure')} error={errors.bloodPressure} />
        <TextField label="Next check-up date" type="date" value={v.nextVisitDate} onChange={set('nextVisitDate')} error={errors.nextVisitDate} />
        <TextAreaField label="Remarks" className="sm:col-span-2" value={v.remarks} onChange={set('remarks')} error={errors.remarks} />
      </div>
      <FormActions formError={formError} submitting={submitting} submitLabel="Record check-up" onCancel={onCancel} />
    </form>
  );
}
