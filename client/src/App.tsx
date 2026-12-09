import type { ReactNode } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/AppLayout';
import { RequireAuth } from './components/RequireAuth';
import { ToastProvider } from './components/Toast';
import { AuthProvider, useAuth } from './features/auth/AuthProvider';
import { CsvImportPage } from './features/csv-import/CsvImportPage';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { DisasterDetailPage } from './features/disaster-listings/DisasterDetailPage';
import { DisastersPage } from './features/disaster-listings/DisastersPage';
import { HealthAssessmentPage } from './features/health-assessment/HealthAssessmentPage';
import { HouseholdDetailPage } from './features/households/HouseholdDetailPage';
import { HouseholdsPage } from './features/households/HouseholdsPage';
import { MaternalHealthPage } from './features/maternal-health/MaternalHealthPage';
import { PregnancyDetailPage } from './features/maternal-health/PregnancyDetailPage';
import { ReportsPage } from './features/reports/ReportsPage';
import { ResidentDetailPage } from './features/residents/ResidentDetailPage';
import { ResidentsPage } from './features/residents/ResidentsPage';
import type { Permission } from './lib/types';
import { LoginPage } from './pages/LoginPage';
import { SetPasswordPage } from './pages/SetPasswordPage';

const ROUTES: [string, Permission, ReactNode][] = [
  ['/', 'dashboard:view', <DashboardPage />],
  ['/residents', 'residents:read', <ResidentsPage />],
  ['/residents/:id', 'residents:read', <ResidentDetailPage />],
  ['/households', 'households:read', <HouseholdsPage />],
  ['/households/:id', 'households:read', <HouseholdDetailPage />],
  ['/disaster-listings', 'disaster-listings:read', <DisastersPage />],
  ['/disaster-listings/:id', 'disaster-listings:read', <DisasterDetailPage />],
  ['/health-assessment', 'health-assessment:read', <HealthAssessmentPage />],
  ['/maternal-health', 'maternal-health:read', <MaternalHealthPage />],
  ['/maternal-health/:id', 'maternal-health:read', <PregnancyDetailPage />],
  ['/reports', 'reports:read', <ReportsPage />],
  ['/import', 'residents:import', <CsvImportPage />],
];

/** Staff opening an invitation or password-reset link choose a password before anything else. */
function PasswordGate({ children }: { children: ReactNode }) {
  const { needsPassword, user } = useAuth();
  return needsPassword && user ? <SetPasswordPage /> : <>{children}</>;
}

export function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <PasswordGate>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route
                element={
                  <RequireAuth>
                    <AppLayout />
                  </RequireAuth>
                }
              >
                {ROUTES.map(([path, permission, page]) => (
                  <Route key={path} path={path} element={<RequireAuth permission={permission}>{page}</RequireAuth>} />
                ))}
                <Route path="*" element={<p className="text-slate-600">Page not found.</p>} />
              </Route>
            </Routes>
          </PasswordGate>
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  );
}
