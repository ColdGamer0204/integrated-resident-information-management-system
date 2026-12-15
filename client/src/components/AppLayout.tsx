import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthProvider';
import { ROLE_LABELS } from '../lib/format';
import { MODULES } from '../lib/modules';
import { DownloadAppLink } from './DownloadAppLink';
import { Button } from './ui';

export function AppLayout() {
  const { user, mode, can, signOut } = useAuth();

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="no-print bg-brand-900 text-white md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0">
        <div className="flex items-center gap-3 border-b border-white/10 px-5 py-4">
          {/* White tile keeps the logo on its own white background without cropping it. */}
          <img src="/assets/irims-logo-192.png" alt="IRIMS logo" width={192} height={192} className="h-11 w-11 shrink-0 rounded-md bg-white p-0.5" />
          <div>
            <p className="text-lg font-bold tracking-wide">IRIMS</p>
            <p className="text-xs text-brand-100">Barangay Pangabugan</p>
          </div>
        </div>
        <nav aria-label="Main navigation" className="flex gap-1 overflow-x-auto p-3 md:flex-col">
          {MODULES.filter((m) => can(m.permission)).map((m) => (
            <NavLink
              key={m.path}
              to={m.path}
              end={m.path === '/'}
              className={({ isActive }) =>
                `flex items-center justify-between md:flex-col md:items-start whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium ${
                  isActive ? 'bg-white/15 text-white' : 'text-brand-100 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              {m.label}
              {m.sensitive && <span className="ml-2 text-[10px] font-semibold uppercase text-amber-300 md:ml-0">Health personnel only</span>}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-slate-200 bg-white px-6 py-3">
          <div className="flex items-center gap-3 text-sm">
            {mode === 'demo' && (
              <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900" title="Supabase not connected: demo sign-in and local sample data">
                DEMO MODE
              </span>
            )}
            <div>
              <p className="font-medium text-slate-900">{user?.email}</p>
              <p className="text-xs text-slate-500">{user?.role ? ROLE_LABELS[user.role] : 'No role assigned'}</p>
            </div>
          </div>
          <div className="flex gap-2">
            <DownloadAppLink />
            <Button variant="secondary" onClick={signOut}>
              Sign out
            </Button>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
