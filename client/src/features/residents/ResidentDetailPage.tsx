import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useToast } from '../../components/Toast';
import {
  Badge,
  Button,
  Card,
  CheckboxField,
  ConfirmDialog,
  DataTable,
  DetailList,
  ErrorMessage,
  FormActions,
  Loading,
  Modal,
  PageHeader,
  SelectField,
  StatusBadge,
  TextAreaField,
  TextField,
} from '../../components/ui';
import { ApiError, send } from '../../lib/api';
import { capitalize, formatDate, formatDateTime, todayIso } from '../../lib/format';
import { useApi, useForm } from '../../lib/hooks';
import { RELATIONSHIPS, RESIDENT_STATUSES, type HouseholdDetail, type HouseholdListItem, type ResidentDetail } from '../../lib/types';
import { useAuth } from '../auth/AuthProvider';
import { ResidentForm } from './ResidentForm';

export function ResidentDetailPage() {
  const { id = '' } = useParams();
  const { can } = useAuth();
  const toast = useToast();
  const { data: r, loading, error, reload, setData } = useApi<ResidentDetail>(`/residents/${id}`);
  const [modal, setModal] = useState<'edit' | 'status' | 'correct' | 'assign' | 'remove' | null>(null);
  const [busy, setBusy] = useState(false);

  if (loading && !r) return <Loading />;
  if (error || !r) return <ErrorMessage message={error ?? 'Resident not found.'} onRetry={reload} />;
  const canWrite = can('residents:write');
  const canManageHousehold = can('households:write');
  const canCorrect = can('residents:correct-status');

  async function removeFromHousehold() {
    setBusy(true);
    try {
      await send('DELETE', `/households/${r!.householdId}/members/${r!.id}`);
      toast(`${r!.fullName} was removed from household ${r!.householdNumber}. The resident record was kept.`);
      setModal(null);
      reload();
    } catch (e) {
      toast((e as ApiError).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <PageHeader
        back={<Link to="/residents" className="text-brand-700 hover:underline">← Residents</Link>}
        title={r.fullName}
        subtitle={<span className="inline-flex items-center gap-2">Resident ID {r.id} · <StatusBadge status={r.status} /></span>}
        actions={
          (canWrite || canCorrect) && (
            <>
              {canCorrect && r.correctableTo && (
                <Button variant="secondary" onClick={() => setModal('correct')}>
                  Correct status
                </Button>
              )}
              {canWrite && (
                <>
              <Button variant="secondary" onClick={() => setModal('edit')}>Edit details</Button>
              <Button onClick={() => setModal('status')} disabled={r.status === 'deceased'} title={r.status === 'deceased' ? 'Deceased status is final' : undefined}>
                Update status
              </Button>
                </>
              )}
            </>
          )
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Personal information" className="lg:col-span-2">
          <DetailList
            items={[
              ['Full name', [r.firstName, r.middleName, r.lastName, r.suffix].filter(Boolean).join(' ')],
              ['Sex', capitalize(r.sex)],
              ['Birthdate', `${formatDate(r.birthDate)} (${r.age} yrs)`],
              ['Civil status', capitalize(r.civilStatus)],
              ['Purok', r.purok],
              ['Address', r.address],
              ['Contact number', r.contactNumber],
              ['Occupation', r.occupation],
              ['Educational attainment', r.educationalAttainment],
              ['Religion', r.religion],
              ['PWD', r.isPwd ? 'Yes' : 'No'],
              ['4Ps member', r.is4psMember ? 'Yes' : 'No'],
            ]}
          />
        </Card>

        <Card title="Household">
          {r.household ? (
            <div className="text-sm">
              <Link to={`/households/${r.household.id}`} className="text-lg font-semibold text-brand-700 hover:underline">
                {r.household.householdNumber}
              </Link>
              <p className="text-slate-600">{r.household.address}</p>
              <p className="text-slate-600">{r.household.purok}</p>
              <p className="mt-2">
                Relationship to head: <span className="font-medium">{r.relationshipToHead ?? '—'}</span>
              </p>
              {canManageHousehold && (
                <Button variant="secondary" className="mt-4" onClick={() => setModal('remove')}>
                  Remove from household
                </Button>
              )}
            </div>
          ) : (
            <div className="text-sm text-slate-600">
              <p>Not assigned to a household.</p>
              {canManageHousehold && r.status === 'active' && (
                <Button className="mt-3" onClick={() => setModal('assign')}>
                  Assign to household
                </Button>
              )}
            </div>
          )}
        </Card>
      </div>

      {r.household && <HouseholdMembersCard householdId={r.household.id} householdNumber={r.household.householdNumber} currentId={r.id} />}

      {r.householdHistory.length > 0 && (
        <Card title="Household membership history" className="mt-6">
          <DataTable
            caption="Household membership history"
            rows={r.householdHistory}
            rowKey={(m) => m.id}
            columns={[
              { header: 'Household', cell: (m) => <Link to={`/households/${m.householdId}`} className="text-brand-700 hover:underline">{m.householdNumber}</Link> },
              { header: 'Family position', cell: (m) => m.familyPosition },
              { header: 'From', cell: (m) => formatDate(m.startDate) },
              { header: 'To', cell: (m) => (m.endDate ? formatDate(m.endDate) : <span className="font-medium text-emerald-700">Current</span>) },
              { header: 'Reason ended', cell: (m) => m.endReason || '—' },
            ]}
          />
        </Card>
      )}

      <Card title="Status history" className="mt-6">
        <DataTable
          caption="Status history"
          rows={r.statusHistory}
          rowKey={(h) => h.id}
          columns={[
            { header: 'Effective date', cell: (h) => formatDate(h.effectiveDate) },
            {
              header: 'Change',
              cell: (h) => (
                <span className="inline-flex flex-wrap items-center gap-1">
                  {h.isCorrection && <Badge tone="restricted">Correction</Badge>}
                  {h.fromStatus && <>{capitalize(h.fromStatus)} →</>} <StatusBadge status={h.toStatus} />
                </span>
              ),
            },
            { header: 'Reason / reference', cell: (h) => h.reason || '—' },
            { header: 'Recorded by', cell: (h) => <span className="text-xs">{h.recordedBy}<br />{formatDateTime(h.recordedAt)}</span> },
          ]}
        />
      </Card>

      <Modal open={modal === 'edit'} title="Edit resident" onClose={() => setModal(null)} wide>
        <ResidentForm
          resident={r}
          onCancel={() => setModal(null)}
          onSaved={(saved) => {
            setData(saved);
            setModal(null);
            toast('Resident details were saved.');
          }}
        />
      </Modal>

      <Modal open={modal === 'status'} title="Update resident status" onClose={() => setModal(null)}>
        <StatusForm
          resident={r}
          onCancel={() => setModal(null)}
          onSaved={(saved) => {
            setData(saved);
            setModal(null);
            toast(`Status changed to ${capitalize(saved.status).toLowerCase()}. History was kept.`);
          }}
        />
      </Modal>

      <Modal open={modal === 'correct'} title="Correct resident status" onClose={() => setModal(null)}>
        <CorrectionForm
          resident={r}
          onCancel={() => setModal(null)}
          onSaved={(saved) => {
            setData(saved);
            setModal(null);
            toast(`Status corrected to ${capitalize(saved.status).toLowerCase()}. The mistaken entry was kept in the history.`);
          }}
        />
      </Modal>

      <Modal open={modal === 'assign'} title="Assign to household" onClose={() => setModal(null)}>
        <AssignHouseholdForm
          residentId={r.id}
          onCancel={() => setModal(null)}
          onSaved={(hh) => {
            setModal(null);
            toast(`${r.fullName} was added to household ${hh}.`);
            reload();
          }}
        />
      </Modal>

      <ConfirmDialog
        open={modal === 'remove'}
        title="Remove from household?"
        message={<>Remove <strong>{r.fullName}</strong> from household <strong>{r.householdNumber}</strong>? The resident record and history are kept.</>}
        confirmLabel="Remove from household"
        danger
        busy={busy}
        onCancel={() => setModal(null)}
        onConfirm={removeFromHousehold}
      />
    </div>
  );
}

/** Everyone in the resident's current household, so staff can move between members without going back to the household page. */
function HouseholdMembersCard({ householdId, householdNumber, currentId }: { householdId: string; householdNumber: string; currentId: string }) {
  const { data: h, error, reload } = useApi<HouseholdDetail>(`/households/${householdId}`);
  return (
    <Card title={`Members of household ${householdNumber}`} className="mt-6">
      {error ? (
        <ErrorMessage message={error} onRetry={reload} />
      ) : !h ? (
        <Loading />
      ) : (
        <DataTable
          caption={`Members of household ${householdNumber}`}
          rows={h.members}
          rowKey={(m) => m.id}
          columns={[
            {
              header: 'Name',
              cell: (m) =>
                m.id === currentId ? (
                  <span className="font-medium">{m.fullName} <span className="text-xs text-slate-500">(this resident)</span></span>
                ) : (
                  <Link to={`/residents/${m.id}`} className="font-medium text-brand-700 hover:underline">{m.fullName}</Link>
                ),
            },
            { header: 'Relationship', cell: (m) => m.relationshipToHead ?? '—' },
            { header: 'Sex', cell: (m) => capitalize(m.sex) },
            { header: 'Age', cell: (m) => m.age },
            { header: 'Status', cell: (m) => <StatusBadge status={m.status} /> },
          ]}
        />
      )}
    </Card>
  );
}

/** FR-006: status change with effective date and reason; a confirmation step precedes saving. */
function StatusForm({ resident, onSaved, onCancel }: { resident: ResidentDetail; onSaved: (r: ResidentDetail) => void; onCancel: () => void }) {
  const { values: v, set, errors, formError, submitting, submit } = useForm({ status: '', effectiveDate: todayIso(), reason: '', endHouseholdMembership: false });
  const [confirming, setConfirming] = useState(false);

  async function save() {
    const saved = await submit(() => send<ResidentDetail>('POST', `/residents/${resident.id}/status`, v));
    setConfirming(false);
    if (saved) onSaved(saved);
  }

  return (
    <form
      noValidate
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        setConfirming(true);
      }}
    >
      <p className="mb-4 text-sm text-slate-600">
        Current status: <StatusBadge status={resident.status} />. The resident record is never deleted; this change is added to the status history.
      </p>
      <div className="grid gap-4">
        <SelectField
          label="New status"
          required
          placeholder="Select…"
          options={RESIDENT_STATUSES.filter((s) => s !== resident.status)}
          value={v.status}
          onChange={(s) => {
            set('status')(s);
            set('endHouseholdMembership')(s === 'transferred-out');
          }}
          error={errors.status}
        />
        <TextField label="Effective date" type="date" required max={todayIso()} value={v.effectiveDate} onChange={set('effectiveDate')} error={errors.effectiveDate} />
        <TextAreaField label="Reason / reference" hint="e.g. death certificate no., destination of transfer" value={v.reason} onChange={set('reason')} error={errors.reason} />
        {resident.householdId && v.status && v.status !== 'active' && (
          <CheckboxField
            label={`Also end membership in household ${resident.householdNumber} (history is kept)`}
            checked={v.endHouseholdMembership}
            onChange={set('endHouseholdMembership')}
          />
        )}
      </div>
      <FormActions formError={formError} submitting={submitting} submitLabel="Continue" onCancel={onCancel} />
      <ConfirmDialog
        open={confirming}
        title="Confirm status change"
        message={
          <>
            Change <strong>{resident.fullName}</strong> to <strong>{capitalize(v.status) || '—'}</strong> effective {formatDate(v.effectiveDate)}?
            {v.endHouseholdMembership && ` Their membership in household ${resident.householdNumber} will end.`}
            {v.status === 'deceased' && ' Deceased status cannot be changed afterwards.'}
          </>
        }
        confirmLabel="Save status"
        danger={v.status === 'deceased'}
        busy={submitting}
        onCancel={() => setConfirming(false)}
        onConfirm={save}
      />
    </form>
  );
}

/**
 * OI-15 controlled correction: restores the status before the last change. Administrator only (server-enforced).
 * The mistaken entry stays in the history; a correction entry records both statuses, the date and the user.
 */
function CorrectionForm({ resident, onSaved, onCancel }: { resident: ResidentDetail; onSaved: (r: ResidentDetail) => void; onCancel: () => void }) {
  const { values: v, set, errors, formError, submitting, submit } = useForm({ reason: '' });
  const [confirming, setConfirming] = useState(false);
  const target = resident.correctableTo ?? 'active';
  const last = resident.statusHistory[0];

  async function save() {
    const saved = await submit(() => send<ResidentDetail>('POST', `/residents/${resident.id}/status-correction`, { correctedStatus: target, reason: v.reason }));
    setConfirming(false);
    if (saved) onSaved(saved);
  }

  return (
    <form
      noValidate
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        if (!v.reason.trim()) {
          void submit(() => Promise.reject(new ApiError('Please correct the highlighted fields.', 400, { reason: 'Reason for correction is required.' })));
          return;
        }
        setConfirming(true);
      }}
    >
      <p className="text-sm text-slate-600">
        Use this only when the last status change was entered by mistake. It restores the status before that change. The mistaken entry stays in
        the status history and a correction entry is added with your name and today&apos;s date.
      </p>
      <dl className="my-4 grid grid-cols-2 gap-3 rounded-md bg-slate-50 p-3 text-sm">
        <div>
          <dt className="text-xs uppercase text-slate-500">Current (mistaken) status</dt>
          <dd className="mt-1"><StatusBadge status={resident.status} /></dd>
        </div>
        <div>
          <dt className="text-xs uppercase text-slate-500">Corrected status</dt>
          <dd className="mt-1"><StatusBadge status={target} /></dd>
        </div>
        {last && (
          <div className="col-span-2 text-xs text-slate-500">
            Mistaken change: {capitalize(last.fromStatus ?? '')} → {capitalize(last.toStatus)}, effective {formatDate(last.effectiveDate)}, recorded by {last.recordedBy}
          </div>
        )}
      </dl>
      <TextAreaField
        label="Reason for correction"
        required
        hint="e.g. recorded on the wrong resident; reference of the report or document"
        value={v.reason}
        onChange={set('reason')}
        error={errors.reason}
      />
      {resident.householdHistory.some((m) => m.endDate && m.endDate >= last?.effectiveDate) && (
        <p className="mt-3 text-xs text-amber-800">
          Household membership that was ended is not restored automatically. Re-add the resident from the household page if needed.
        </p>
      )}
      <FormActions formError={formError} submitting={submitting} submitLabel="Continue" onCancel={onCancel} />
      <ConfirmDialog
        open={confirming}
        title="Confirm status correction"
        message={
          <>
            Correct <strong>{resident.fullName}</strong> from <strong>{capitalize(resident.status)}</strong> to <strong>{capitalize(target)}</strong>? The
            mistaken entry will remain in the status history.
          </>
        }
        confirmLabel="Save correction"
        busy={submitting}
        onCancel={() => setConfirming(false)}
        onConfirm={save}
      />
    </form>
  );
}

/** Calls Household Management, which owns membership (LW9 F4). */
export function AssignHouseholdForm({ residentId, onSaved, onCancel }: { residentId: string; onSaved: (householdNumber: string) => void; onCancel: () => void }) {
  const { data: households } = useApi<HouseholdListItem[]>('/households');
  const { values: v, set, errors, formError, submitting, submit } = useForm({ householdId: '', relationshipToHead: '' });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!v.householdId) return void submit(() => Promise.reject(new ApiError('Please correct the highlighted fields.', 400, { householdId: 'Select a household.' })));
    const saved = await submit(() => send<{ householdNumber: string }>('POST', `/households/${v.householdId}/members`, { residentId, relationshipToHead: v.relationshipToHead }));
    if (saved) onSaved(saved.householdNumber);
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <SelectField
        label="Household"
        required
        placeholder={households ? 'Select a household…' : 'Loading…'}
        options={(households ?? []).map((h) => ({ value: h.id, label: `${h.householdNumber} · ${h.headName ?? 'No head'} · ${h.purok}` }))}
        value={v.householdId}
        onChange={set('householdId')}
        error={errors.householdId}
      />
      <SelectField label="Relationship to household head" required placeholder="Select…" options={RELATIONSHIPS.map((x) => ({ value: x, label: x }))} value={v.relationshipToHead} onChange={set('relationshipToHead')} error={errors.relationshipToHead} />
      <FormActions formError={formError} submitting={submitting} submitLabel="Assign" onCancel={onCancel} />
    </form>
  );
}
