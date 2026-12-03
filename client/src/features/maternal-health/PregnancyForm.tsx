import type { FormEvent } from 'react';
import { ResidentPicker } from '../../components/ResidentPicker';
import { FormActions, TextAreaField, TextField } from '../../components/ui';
import { send } from '../../lib/api';
import { todayIso } from '../../lib/format';
import { numOrNull, useForm } from '../../lib/hooks';
import type { Pregnancy, PregnancyDetail } from '../../lib/types';

/** FR-009: provisional fields (OI-05). LMP/EDD are entered by health personnel; nothing is calculated. */
export function PregnancyForm({ pregnancy, onSaved, onCancel }: { pregnancy?: Pregnancy; onSaved: (p: PregnancyDetail) => void; onCancel: () => void }) {
  const { values: v, set, errors, formError, submitting, submit } = useForm({
    residentId: pregnancy?.residentId ?? '',
    lmp: pregnancy?.lmp ?? '',
    edd: pregnancy?.edd ?? '',
    gravida: pregnancy?.gravida?.toString() ?? '',
    para: pregnancy?.para?.toString() ?? '',
    remarks: pregnancy?.remarks ?? '',
  });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const body = { ...v, lmp: v.lmp || null, edd: v.edd || null, gravida: numOrNull(v.gravida), para: numOrNull(v.para) };
    const saved = await submit(() =>
      pregnancy ? send<PregnancyDetail>('PUT', `/pregnancies/${pregnancy.id}`, body) : send<PregnancyDetail>('POST', '/pregnancies', body),
    );
    if (saved) onSaved(saved);
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        {!pregnancy && (
          <div className="sm:col-span-2">
            <ResidentPicker label="Resident (active, female)" required filter={{ status: 'active', sex: 'female' }} value={v.residentId} onChange={set('residentId')} error={errors.residentId} />
          </div>
        )}
        <TextField label="Last menstrual period (LMP)" type="date" max={todayIso()} value={v.lmp} onChange={set('lmp')} error={errors.lmp} />
        <TextField label="Expected date of delivery (EDD)" type="date" value={v.edd} onChange={set('edd')} error={errors.edd} />
        <TextField label="Gravida" type="number" min={1} value={v.gravida} onChange={set('gravida')} error={errors.gravida} />
        <TextField label="Para" type="number" min={0} value={v.para} onChange={set('para')} error={errors.para} />
        <TextAreaField label="Remarks" className="sm:col-span-2" value={v.remarks} onChange={set('remarks')} error={errors.remarks} />
      </div>
      <p className="mt-3 text-xs text-slate-500">Provisional fields pending RHU confirmation. The system does not calculate EDD or make clinical judgements.</p>
      <FormActions formError={formError} submitting={submitting} submitLabel={pregnancy ? 'Save changes' : 'Record pregnancy'} onCancel={onCancel} />
    </form>
  );
}
