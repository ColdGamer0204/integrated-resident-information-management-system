import type { FormEvent } from 'react';
import { CheckboxField, FormActions, SelectField, TextField } from '../../components/ui';
import { send } from '../../lib/api';
import { useForm } from '../../lib/hooks';
import { CIVIL_STATUSES, EDUCATION_LEVELS, PUROKS, REGISTRATION_TYPES, SEXES, type Resident, type ResidentDetail } from '../../lib/types';
import { todayIso } from '../../lib/format';

const EMPTY = {
  firstName: '',
  middleName: '',
  lastName: '',
  suffix: '',
  sex: '',
  birthDate: '',
  civilStatus: '',
  purok: '',
  address: '',
  contactNumber: '',
  occupation: '',
  educationalAttainment: '',
  religion: '',
  isPwd: false,
  is4psMember: false,
};

/** Register (FR-001 / FR-007 newborn) or edit a resident. Required: name, sex, birthdate (OI-01). */
export function ResidentForm({ resident, onSaved, onCancel }: { resident?: Resident; onSaved: (r: ResidentDetail) => void; onCancel: () => void }) {
  const initial = resident ? (Object.fromEntries(Object.keys(EMPTY).map((k) => [k, resident[k as keyof Resident]])) as typeof EMPTY) : EMPTY;
  const { values: v, set, errors, formError, submitting, submit } = useForm({ ...initial, registrationType: 'Existing resident', registeredOn: todayIso() });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const saved = await submit(() =>
      resident ? send<ResidentDetail>('PUT', `/residents/${resident.id}`, v) : send<ResidentDetail>('POST', '/residents', v), // registrationType and registeredOn are ignored on edit
    );
    if (saved) onSaved(saved);
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        {!resident && (
          <SelectField
            label="Registration type"
            required
            hint="Newborn (FR-007) or transferred in (moving into the barangay) is recorded in the status history."
            options={REGISTRATION_TYPES.map((x) => ({ value: x, label: x }))}
            value={v.registrationType}
            onChange={set('registrationType')}
            error={errors.registrationType}
          />
        )}
        {!resident && (
          <TextField
            label="Date registered"
            type="date"
            required
            max={todayIso()}
            hint="For residents from previous years, enter the original date. The yearly report uses it."
            value={v.registeredOn}
            onChange={set('registeredOn')}
            error={errors.registeredOn}
          />
        )}
        <TextField label="First name" required value={v.firstName} onChange={set('firstName')} error={errors.firstName} autoFocus />
        <TextField label="Middle name" value={v.middleName} onChange={set('middleName')} error={errors.middleName} />
        <TextField label="Last name" required value={v.lastName} onChange={set('lastName')} error={errors.lastName} />
        <TextField label="Suffix" placeholder="Jr., III" value={v.suffix} onChange={set('suffix')} error={errors.suffix} />
        <SelectField label="Sex" required placeholder="Select…" options={SEXES} value={v.sex} onChange={set('sex')} error={errors.sex} />
        <TextField label="Birthdate" type="date" required max={todayIso()} value={v.birthDate} onChange={set('birthDate')} error={errors.birthDate} />
        <SelectField label="Civil status" placeholder="Not set" options={CIVIL_STATUSES} value={v.civilStatus} onChange={set('civilStatus')} error={errors.civilStatus} />
        <SelectField label="Purok" placeholder="Not set" options={PUROKS} value={v.purok} onChange={set('purok')} error={errors.purok} />
        <TextField label="Address" className="sm:col-span-2" value={v.address} onChange={set('address')} error={errors.address} />
        <TextField label="Contact number" placeholder="09XXXXXXXXX" value={v.contactNumber} onChange={set('contactNumber')} error={errors.contactNumber} />
        <TextField label="Occupation" value={v.occupation} onChange={set('occupation')} error={errors.occupation} />
        <SelectField label="Educational attainment" placeholder="Not set" hint="“… level” = still studying or did not finish" options={EDUCATION_LEVELS} value={v.educationalAttainment} onChange={set('educationalAttainment')} error={errors.educationalAttainment} />
        <TextField label="Religion" value={v.religion} onChange={set('religion')} error={errors.religion} />
        <div className="flex flex-wrap gap-6 sm:col-span-2">
          <CheckboxField label="Person with disability (PWD)" checked={v.isPwd} onChange={set('isPwd')} />
          <CheckboxField label="4Ps member" checked={v.is4psMember} onChange={set('is4psMember')} />
        </div>
      </div>
      <p className="mt-3 text-xs text-slate-500">Fields marked * are required. The official field list is pending barangay confirmation.</p>
      <FormActions formError={formError} submitting={submitting} submitLabel={resident ? 'Save changes' : 'Register resident'} onCancel={onCancel} />
    </form>
  );
}
