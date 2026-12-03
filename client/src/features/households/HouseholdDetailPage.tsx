import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ResidentPicker } from '../../components/ResidentPicker';
import { useToast } from '../../components/Toast';
import { Button, Card, ConfirmDialog, DataTable, DetailList, EmptyState, ErrorMessage, FormActions, Loading, Modal, PageHeader, SelectField, StatusBadge } from '../../components/ui';
import { ApiError, send } from '../../lib/api';
import { capitalize } from '../../lib/format';
import { useApi, useForm } from '../../lib/hooks';
import { RELATIONSHIPS, type HouseholdDetail, type ResidentListItem } from '../../lib/types';
import { useAuth } from '../auth/AuthProvider';
import { HouseholdForm } from './HouseholdForm';

const RELATIONSHIP_OPTIONS = RELATIONSHIPS.map((x) => ({ value: x, label: x }));

export function HouseholdDetailPage() {
  const { id = '' } = useParams();
  const { can } = useAuth();
  const toast = useToast();
  const { data: h, loading, error, reload, setData } = useApi<HouseholdDetail>(`/households/${id}`);
  const [modal, setModal] = useState<'edit' | 'add' | null>(null);
  const [removing, setRemoving] = useState<ResidentListItem | null>(null);
  const [busy, setBusy] = useState(false);

  if (loading && !h) return <Loading />;
  if (error || !h) return <ErrorMessage message={error ?? 'Household not found.'} onRetry={reload} />;
  const canWrite = can('households:write');

  async function changeRelationship(member: ResidentListItem, relationshipToHead: string) {
    try {
      setData(await send<HouseholdDetail>('PUT', `/households/${h!.id}/members/${member.id}`, { relationshipToHead }));
      toast(`${member.fullName} is now recorded as ${relationshipToHead}.`);
    } catch (e) {
      toast((e as ApiError).message, 'error');
    }
  }

  async function removeMember() {
    if (!removing) return;
    setBusy(true);
    try {
      setData(await send<HouseholdDetail>('DELETE', `/households/${h!.id}/members/${removing.id}`));
      toast(`${removing.fullName} was removed from the household. The resident record was kept.`);
      setRemoving(null);
    } catch (e) {
      toast((e as ApiError).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <PageHeader
        back={<Link to="/households" className="text-brand-700 hover:underline">← Households</Link>}
        title={`Household ${h.householdNumber}${h.householdName ? ` – ${h.householdName}` : ''}`}
        subtitle={`${h.purok} · ${h.address}`}
        actions={
          canWrite && (
            <>
              <Button variant="secondary" onClick={() => setModal('edit')}>Edit household</Button>
              <Button onClick={() => setModal('add')}>+ Add member</Button>
            </>
          )
        }
      />

      <Card title="Household information">
        <DetailList
          items={[
            ['Household / family number', h.householdNumber],
            ['Household name', h.householdName ?? ''],
            ['Household head', h.headName],
            ['Purok', h.purok],
            ['Complete address', h.address],
            ['Residency', h.residencyType],
            ['Length of residency', h.yearsOfResidency === null ? '' : `${h.yearsOfResidency} year${h.yearsOfResidency === 1 ? '' : 's'}`],
            ['Members', `${h.activeMemberCount} active / ${h.memberCount} total`],
          ]}
        />
      </Card>

      <Card title="Household members" className="mt-6">
        <DataTable
          caption="Household members"
          rows={h.members}
          rowKey={(m) => m.id}
          empty={<EmptyState title="No members yet.">{canWrite && 'Use “Add member” to link existing residents.'}</EmptyState>}
          columns={[
            { header: 'Name', cell: (m) => <Link to={`/residents/${m.id}`} className="font-medium text-brand-700 hover:underline">{m.fullName}</Link> },
            {
              header: 'Relationship',
              cell: (m) =>
                canWrite && m.status === 'active' ? (
                  <select
                    aria-label={`Relationship of ${m.fullName}`}
                    value={m.relationshipToHead ?? ''}
                    onChange={(e) => changeRelationship(m, e.target.value)}
                    className="rounded-md border border-slate-300 px-2 py-1 text-sm"
                  >
                    {RELATIONSHIPS.map((x) => <option key={x}>{x}</option>)}
                  </select>
                ) : (
                  m.relationshipToHead ?? '—'
                ),
            },
            { header: 'Sex', cell: (m) => capitalize(m.sex) },
            { header: 'Age', cell: (m) => m.age },
            { header: 'Status', cell: (m) => <StatusBadge status={m.status} /> },
            ...(canWrite
              ? [{ header: 'Actions', cell: (m: ResidentListItem) => <Button variant="ghost" onClick={() => setRemoving(m)}>Remove</Button> }]
              : []),
          ]}
        />
      </Card>

      <Modal open={modal === 'edit'} title="Edit household" onClose={() => setModal(null)} wide>
        <HouseholdForm
          household={h}
          onCancel={() => setModal(null)}
          onSaved={(saved) => {
            setData(saved);
            setModal(null);
            toast('Household details were saved.');
          }}
        />
      </Modal>

      <Modal open={modal === 'add'} title="Add household member" onClose={() => setModal(null)}>
        <AddMemberForm
          householdId={h.id}
          onCancel={() => setModal(null)}
          onSaved={(saved) => {
            setData(saved);
            setModal(null);
            toast('Member was added to the household.');
          }}
        />
      </Modal>

      <ConfirmDialog
        open={!!removing}
        title="Remove household member?"
        message={<>Remove <strong>{removing?.fullName}</strong> from household {h.householdNumber}? Only the membership link is removed; the resident record is kept.</>}
        confirmLabel="Remove member"
        danger
        busy={busy}
        onCancel={() => setRemoving(null)}
        onConfirm={removeMember}
      />
    </div>
  );
}

function AddMemberForm({ householdId, onSaved, onCancel }: { householdId: string; onSaved: (h: HouseholdDetail) => void; onCancel: () => void }) {
  const { values: v, set, errors, formError, submitting, submit } = useForm({ residentId: '', relationshipToHead: '' });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const saved = await submit(() => send<HouseholdDetail>('POST', `/households/${householdId}/members`, v));
    if (saved) onSaved(saved);
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <ResidentPicker
        label="Resident (active, not in a household)"
        required
        filter={{ status: 'active', household: 'none' }}
        value={v.residentId}
        onChange={set('residentId')}
        error={errors.residentId}
      />
      <SelectField label="Relationship to household head" required placeholder="Select…" options={RELATIONSHIP_OPTIONS} value={v.relationshipToHead} onChange={set('relationshipToHead')} error={errors.relationshipToHead} />
      <FormActions formError={formError} submitting={submitting} submitLabel="Add member" onCancel={onCancel} />
    </form>
  );
}
