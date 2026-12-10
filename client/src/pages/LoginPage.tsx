import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { DownloadAppLink } from '../components/DownloadAppLink';
import { Button, Loading, TextField } from '../components/ui';
import { useAuth } from '../features/auth/AuthProvider';
import { isSupabaseConfigured } from '../lib/supabase';
import type { Role } from '../lib/types';

export function LoginPage() {
  const { mode, demoAccounts, token, user, loading, error: authError, signIn, demoSignIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (token && user) return <Navigate to="/" replace />;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!email.trim() || !password) return setError('Enter your email and password.');
    setSubmitting(true);
    setError(await signIn(email.trim(), password));
    setSubmitting(false);
  }

  async function onDemo(role: Role) {
    setSubmitting(true);
    setError(await demoSignIn(role));
    setSubmitting(false);
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-900 to-brand-700 p-4">
      <div className="w-full max-w-md rounded-xl bg-white p-8 shadow-xl">
        <div className="mb-6 text-center">
          <img
            src="/assets/irims-logo-512.png"
            alt="IRIMS – Integrated Resident Information Management System logo"
            width={512}
            height={512}
            className="mx-auto mb-3 h-auto w-40 sm:w-48"
          />
          <p className="text-xs font-semibold uppercase tracking-widest text-brand-600">Barangay Pangabugan</p>
          <h1 className="mt-1 text-2xl font-bold text-brand-900">IRIMS</h1>
          <p className="text-sm text-slate-500">Integrated Resident Information Management System</p>
        </div>

        {loading && !mode && <Loading label="Connecting to the server…" />}
        {authError && !mode && (
          <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-800">
            {authError}
          </p>
        )}

        {mode === 'demo' && (
          <div>
            <p className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              <strong>Development demo mode.</strong> Supabase is not connected, so sign-in uses demo accounts with no password and
              fictional sample data. This is not secure and must not hold real resident or health records.
            </p>
            <p className="mb-2 text-sm font-medium text-slate-700">Sign in as:</p>
            <div className="grid gap-3">
              {demoAccounts.map((a) => (
                <button
                  key={a.role}
                  type="button"
                  disabled={submitting}
                  onClick={() => onDemo(a.role)}
                  className="flex min-h-16 w-full flex-col items-start justify-center gap-0.5 rounded-md border border-slate-300 bg-white px-4 py-3 text-left transition hover:border-brand-600 hover:bg-brand-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span className="text-sm font-semibold text-slate-900">
                    {a.label} <span className="font-normal text-slate-500">(demo)</span>
                  </span>
                  <span className="break-all text-xs text-slate-500">{a.email}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {mode === 'supabase' && (
          <form onSubmit={onSubmit} noValidate className="grid gap-4">
            {!isSupabaseConfigured && (
              <p role="alert" className="rounded-md bg-amber-50 p-3 text-sm text-amber-800">
                The client is not configured. Copy <code>client/.env.example</code> to <code>client/.env</code> and add the Supabase URL and anon key.
              </p>
            )}
            <TextField label="Email" type="email" autoComplete="username" value={email} onChange={setEmail} />
            <TextField label="Password" type="password" autoComplete="current-password" value={password} onChange={setPassword} />
            <Button type="submit" disabled={submitting || !isSupabaseConfigured} className="w-full">
              {submitting ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>
        )}

        {mode === 'disabled' && (
          <p role="alert" className="rounded-md bg-amber-50 p-3 text-sm text-amber-800">
            Sign-in is not configured on the server.
          </p>
        )}

        {error && (
          <p role="alert" className="mt-4 text-sm text-red-700">
            {error}
          </p>
        )}

        <div className="mt-6 border-t border-slate-200 pt-4 text-center">
          <DownloadAppLink className="w-full" />
          <p className="mt-2 text-xs text-slate-500">For Android and iPhone. On an iPhone, open this page on the phone. Needs internet.</p>
        </div>
      </div>
    </div>
  );
}
