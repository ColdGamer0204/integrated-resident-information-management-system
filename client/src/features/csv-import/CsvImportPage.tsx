import { useState } from 'react';
import { Button, Card, ConfirmDialog, PageHeader } from '../../components/ui';
import { useToast } from '../../components/Toast';
import { ApiError, send } from '../../lib/api';

type Warning = { kind: string; count: number; examples: string[] };
type Preview =
  | {
      ok: true;
      csv: { residents: number; households: number };
      added: { residents: number; households: number };
      skippedExisting: { residents: number; households: number };
      warnings: Warning[];
      verified?: boolean;
      missing?: string[];
      totals?: { residents: number; households: number };
    }
  | { ok: false; error: string; totalProblems: number; problems: string[] };

type Files = { residents: File | null; households: File | null };

const MAX_BYTES = 2_000_000; // same limit as the server (per file)
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Administrator-only bulk import of residents and households (OI-18). Check first, then import. */
export function CsvImportPage() {
  const toast = useToast();
  const [files, setFiles] = useState<Files>({ residents: null, households: null });
  const [preview, setPreview] = useState<Preview | null>(null);
  const [result, setResult] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);

  async function body() {
    const { residents, households } = files;
    if (!residents || !households) throw new ApiError('Choose both CSV files first.', 400);
    if (residents.size > MAX_BYTES || households.size > MAX_BYTES) throw new ApiError('A file is larger than 2 MB. Split it into smaller files.', 400);
    return {
      residentsCsv: await residents.text(),
      householdsCsv: await households.text(),
      residentsFileName: residents.name,
      householdsFileName: households.name,
    };
  }

  async function run(path: '/imports/csv/preview' | '/imports/csv') {
    setBusy(true);
    setError(null);
    try {
      const res = await send<Preview>('POST', path, await body());
      if (path === '/imports/csv') {
        setResult(res);
        setPreview(null);
        if (res.ok) toast(`Imported ${plural(res.added.residents, 'resident')} and ${plural(res.added.households, 'household')}.`);
      } else {
        setPreview(res);
        setResult(null);
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  }

  const pick = (key: keyof Files) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setFiles((f) => ({ ...f, [key]: e.target.files?.[0] ?? null }));
    setPreview(null);
    setResult(null);
    setError(null);
  };

  const canImport = preview?.ok && preview.added.residents + preview.added.households > 0;

  return (
    <div>
      <PageHeader title="Import residents (CSV)" subtitle="Add many residents and households at once from two CSV files. Administrator only." />

      <Card title="1. Choose the files">
        <div className="grid gap-4 md:grid-cols-2">
          <FileField label="Residents CSV" hint="Resident ID, First Name, Middle Name, Last Name, Sex, Age, Household ID, Household Name, Purok, Relationship to Household Head, Status" onChange={pick('residents')} file={files.residents} />
          <FileField label="Households CSV" hint="Household ID, Household Name, Purok, Household Head, Number of Members" onChange={pick('households')} file={files.households} />
        </div>
        <ul className="mt-4 list-disc pl-5 text-sm text-slate-600">
          <li>Every row is checked first. If any row has a problem, nothing is imported.</li>
          <li>Residents and households whose IDs already exist are skipped, so importing the same files twice is safe.</li>
          <li>Use fictional or authorised data only.</li>
        </ul>
        <div className="mt-4">
          <Button onClick={() => run('/imports/csv/preview')} disabled={busy || !files.residents || !files.households}>
            {busy && !confirming ? 'Checking…' : '2. Check files'}
          </Button>
        </div>
        {error && (
          <p role="alert" className="mt-3 text-sm text-red-700">
            {error}
          </p>
        )}
      </Card>

      {preview && (
        <div className="mt-6">
          <Report title="Check result" data={preview} />
          {canImport && (
            <div className="mt-4">
              <Button onClick={() => setConfirming(true)} disabled={busy}>
                3. Import {plural(preview.added.residents, 'resident')} and {plural(preview.added.households, 'household')}
              </Button>
            </div>
          )}
        </div>
      )}

      {result && (
        <div className="mt-6">
          <Report title="Import result" data={result} />
        </div>
      )}

      <ConfirmDialog
        open={confirming}
        title="Import these records?"
        message={preview?.ok ? `${plural(preview.added.residents, 'resident')} and ${plural(preview.added.households, 'household')} will be added. Existing records are not changed.` : ''}
        confirmLabel="Import"
        busy={busy}
        onConfirm={() => run('/imports/csv')}
        onCancel={() => setConfirming(false)}
      />
    </div>
  );
}

function FileField({ label, hint, file, onChange }: { label: string; hint: string; file: File | null; onChange: (e: React.ChangeEvent<HTMLInputElement>) => void }) {
  return (
    <label className="block text-sm">
      <span className="font-medium text-slate-800">{label}</span>
      <input type="file" accept=".csv,text/csv" onChange={onChange} className="mt-1 block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:text-brand-700" />
      <span className="mt-1 block text-xs text-slate-500">Columns: {hint}</span>
      {file && <span className="mt-1 block text-xs text-slate-600">Selected: {file.name}</span>}
    </label>
  );
}

function Report({ title, data }: { title: string; data: Preview }) {
  if (!data.ok) {
    return (
      <Card title={title}>
        <p role="alert" className="text-sm font-medium text-red-700">
          {data.error} Nothing was imported.
        </p>
        <p className="mt-2 text-sm text-slate-600">
          {data.totalProblems} problem{data.totalProblems === 1 ? '' : 's'} found{data.totalProblems > data.problems.length ? ` (first ${data.problems.length} shown)` : ''}. Fix the files and check again.
        </p>
        <ul className="mt-2 max-h-72 list-disc overflow-auto pl-5 text-sm text-slate-700">
          {data.problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </Card>
    );
  }
  return (
    <Card title={title}>
      <dl className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
        <Stat label="Residents in file" value={data.csv.residents} />
        <Stat label="Households in file" value={data.csv.households} />
        <Stat label={data.verified === undefined ? 'New residents to add' : 'Residents added'} value={data.added.residents} />
        <Stat label={data.verified === undefined ? 'New households to add' : 'Households added'} value={data.added.households} />
        <Stat label="Residents already stored (skipped)" value={data.skippedExisting.residents} />
        <Stat label="Households already stored (skipped)" value={data.skippedExisting.households} />
        {data.totals && <Stat label="Residents now stored" value={data.totals.residents} />}
        {data.totals && <Stat label="Households now stored" value={data.totals.households} />}
      </dl>
      {data.verified === true && <p className="mt-3 text-sm font-medium text-green-700">Checked: every imported record is now stored.</p>}
      {data.verified === false && (
        <p role="alert" className="mt-3 text-sm font-medium text-red-700">
          Some records were not stored ({data.missing?.join(', ')}). Import the same files again: records already stored are skipped.
        </p>
      )}
      {data.added.residents + data.added.households === 0 && data.verified === undefined && <p className="mt-3 text-sm text-slate-600">Nothing new to import: every record in these files is already stored.</p>}
      {data.warnings.length > 0 && (
        <div className="mt-4">
          <p className="text-sm font-medium text-slate-800">Notes (these do not stop the import)</p>
          <ul className="mt-1 list-disc pl-5 text-sm text-slate-600">
            {data.warnings.map((w) => (
              <li key={w.kind}>
                {w.kind}: {w.count} {w.examples.length > 0 && <span className="text-slate-500">(e.g. {w.examples.join('; ')})</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="text-lg font-semibold text-slate-900">{value}</dd>
    </div>
  );
}
