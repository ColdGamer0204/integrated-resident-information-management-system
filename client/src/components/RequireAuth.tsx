import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthProvider';
import type { Permission } from '../lib/types';
import { ErrorMessage, Loading } from './ui';

/** Route guard for the UI only — the server enforces every permission again (NFR-002). */
export function RequireAuth({ permission, children }: { permission?: Permission; children: ReactNode }) {
  const { token, user, loading, error, can } = useAuth();

  if (loading) return <Loading />;
  if (error && !user) return <div className="p-6"><ErrorMessage message={error} onRetry={() => location.reload()} /></div>;
  if (!token || !user) return <Navigate to="/login" replace />;
  if (!user.role) {
    return (
      <p role="alert" className="p-6 text-amber-800">
        Your account has no role assigned yet. Ask the IRIMS administrator to assign one.
      </p>
    );
  }
  if (permission && !can(permission)) {
    return (
      <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-6 text-red-800">
        <p className="font-semibold">Access denied</p>
        <p className="mt-1 text-sm">Your role does not have permission to view this module. Health records are limited to authorized health personnel.</p>
      </div>
    );
  }
  return <>{children}</>;
}
