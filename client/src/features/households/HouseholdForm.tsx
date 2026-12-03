import type { FormEvent } from 'react';
import { FormActions, SelectField, TextField } from '../../components/ui';
import { send } from '../../lib/api';
import { numOrNull, useForm } from '../../lib/hooks';
import { PUROKS, RESIDENCY_TYPES, type Household, type HouseholdDetail } from '../../lib/types';

/** FR-003: create or edit a household. */
export function HouseholdForm({ household, onSaved, onCancel }: { household?: Household; onSaved: (h: HouseholdDetail) => void; onCancel: () => void }) {
  const { values: v, set, errors, formError, submitting, submit } = useForm({
    householdNumber: household?.householdNumber ?? '',
    householdName: household?.householdName ?? '',
    purok: household?.purok ?? '',
    address: household?.address ?? '',
    residencyType: household?.residencyType ?? '',
    yearsOfResidency: household?.yearsOfResidency?.toString() ?? '',
  });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const body = { ...v, yearsOfResidency: numOrNull(v.yearsOfResidency) };
    const saved = await submit(() =>
      household ? send<HouseholdDetail>('PUT', `/households/${household.id}`, body) : send<HouseholdDetail>('POST', '/households', body),
    );
    if (saved) onSaved(saved);
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
      <TextField label="Household / family number" required placeholder="HH-0009" value={v.householdNumber} onChange={set('householdNumber')} error={errors.householdNumber} autoFocus />
      <TextField label="Household name" placeholder="e.g. Santos Household" value={v.householdName} onChange={set('householdName')} error={errors.householdName} />
      <SelectField label="Purok" required placeholder="Select…" options={PUROKS} value={v.purok} onChange={set('purok')} error={errors.purok} />
      <TextField label="Complete address" required className="sm:col-span-2" value={v.address} onChange={set('address')} error={errors.address} />
      <SelectField label="Residency" placeholder="Not set" options={RESIDENCY_TYPES.map((x) => ({ value: x, label: x }))} value={v.residencyType} onChange={set('residencyType')} error={errors.residencyType} />
      <TextField label="Length of residency (years)" type="number" min={0} max={120} value={v.yearsOfResidency} onChange={set('yearsOfResidency')} error={errors.yearsOfResidency} />
      <div className="sm:col-span-2">
        <FormActions formError={formError} submitting={submitting} submitLabel={household ? 'Save changes' : 'Create household'} onCancel={onCancel} />
      </div>
    </form>
  );
}
