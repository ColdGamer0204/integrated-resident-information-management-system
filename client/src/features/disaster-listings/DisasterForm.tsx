import { useMemo, type FormEvent } from 'react';
import { FormActions, SelectField, TextAreaField, TextField } from '../../components/ui';
import { todayIso } from '../../lib/format';
import { send } from '../../lib/api';
import { useApi, useForm } from '../../lib/hooks';
import { DISASTER_TYPES, type Disaster, type DisasterDetail, type HouseholdListItem } from '../../lib/types';

/** FR-008: record a disaster and choose the affected households (whole purok or individually). */
export function DisasterForm({ disaster, onSaved, onCancel }: { disaster?: Disaster; onSaved: (d: DisasterDetail) => void; onCancel: () => void }) {
  const { data: households } = useApi<HouseholdListItem[]>('/households');
  const { values: v, set, errors, formError, submitting, submit } = useForm({
    name: disaster?.name ?? '',
    type: disaster?.type ?? '',
    dateOccurred: disaster?.dateOccurred ?? todayIso(),
    description: disaster?.description ?? '',
    affectedHouseholdIds: disaster?.affectedHouseholdIds ?? ([] as string[]),
  });

  const byPurok = useMemo(() => {
    const groups: Record<string, HouseholdListItem[]> = {};
    for (const h of households ?? []) (groups[h.purok] ??= []).push(h);
    return Object.entries(groups).sort(([a], [b]) => a.localeCompare(b));
  }, [households]);

  const selected = new Set(v.affectedHouseholdIds);
  const toggle = (ids: string[], on: boolean) => {
    const next = new Set(selected);
    ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
    set('affectedHouseholdIds')([...next]);
  };

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const saved = await submit(() => (disaster ? send<DisasterDetail>('PUT', `/disasters/${disaster.id}`, v) : send<DisasterDetail>('POST', '/disasters', v)));
    if (saved) onSaved(saved);
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Disaster / event name" required className="sm:col-span-2" value={v.name} onChange={set('name')} error={errors.name} autoFocus />
        <SelectField label="Type" required placeholder="Select…" options={DISASTER_TYPES.map((x) => ({ value: x, label: x }))} value={v.type} onChange={set('type')} error={errors.type} />
        <TextField label="Date occurred" type="date" required max={todayIso()} value={v.dateOccurred} onChange={set('dateOccurred')} error={errors.dateOccurred} />
        <TextAreaField label="Description" className="sm:col-span-2" value={v.description} onChange={set('description')} error={errors.description} />
      </div>

      <fieldset className="mt-5">
        <legend className="text-sm font-medium text-slate-700">
          Affected households <span className="font-normal text-slate-500">({selected.size} selected)</span>
        </legend>
        {!households && <p className="mt-2 text-sm text-slate-500">Loading households…</p>}
        <div className="mt-2 grid max-h-72 gap-3 overflow-y-auto rounded-md border border-slate-200 p-3">
          {byPurok.map(([purok, list]) => {
            const all = list.every((h) => selected.has(h.id));
            return (
              <div key={purok}>
                <label className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                  <input type="checkbox" className="size-4 accent-brand-700" checked={all} onChange={(e) => toggle(list.map((h) => h.id), e.target.checked)} />
                  {purok} (all {list.length})
                </label>
                <div className="ml-6 mt-1 grid gap-1 sm:grid-cols-2">
                  {list.map((h) => (
                    <label key={h.id} className="flex items-center gap-2 text-sm text-slate-700">
                      <input type="checkbox" className="size-4 accent-brand-700" checked={selected.has(h.id)} onChange={(e) => toggle([h.id], e.target.checked)} />
                      {h.householdNumber} · {h.headName ?? 'No head'} ({h.activeMemberCount})
                    </label>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </fieldset>
      <FormActions formError={formError} submitting={submitting} submitLabel={disaster ? 'Save changes' : 'Record disaster'} onCancel={onCancel} />
    </form>
  );
}
