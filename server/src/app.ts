import cors from 'cors';
import express from 'express';
import { authenticationRouter } from './modules/authentication/index.js';
import { csvImportRouter } from './modules/csv-import/index.js';
import { disasterListingsRouter } from './modules/disaster-listings/index.js';
import { healthAssessmentRouter } from './modules/health-assessment/index.js';
import { householdsRouter } from './modules/households/index.js';
import { maternalHealthRouter } from './modules/maternal-health/index.js';
import { dashboardRouter, reportsRouter } from './modules/reporting/index.js';
import { residentsRouter } from './modules/residents/index.js';
import { authenticate, errorHandler, requirePermission } from './request-handler/index.js';
import { dataStore } from './data-access/supabase-store.js';
import { authMode, config, isSupabaseConfigured } from './shared/config.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors({ origin: config.clientOrigin }));
  // CSV import sends whole files, so its route reads larger bodies; every other route keeps 100 kB.
  app.use('/api/imports', express.json({ limit: '6mb' }));
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', supabaseConfigured: isSupabaseConfigured(), authMode: authMode(), dataStore: dataStore() });
  });

  app.use('/api/auth', authenticationRouter);

  // Every business module sits behind the request handler (LW9 F1): authenticate, then the module's read permission.
  // Write routes add their own requirePermission('<module>:write') inside each router.
  app.use('/api/dashboard', authenticate, requirePermission('dashboard:view'), dashboardRouter);
  app.use('/api/residents', authenticate, requirePermission('residents:read'), residentsRouter);
  app.use('/api/households', authenticate, requirePermission('households:read'), householdsRouter);
  app.use('/api/disasters', authenticate, requirePermission('disaster-listings:read'), disasterListingsRouter);
  app.use('/api/health-assessments', authenticate, requirePermission('health-assessment:read'), healthAssessmentRouter);
  app.use('/api/pregnancies', authenticate, requirePermission('maternal-health:read'), maternalHealthRouter);
  app.use('/api/reports', authenticate, requirePermission('reports:read'), reportsRouter);
  app.use('/api/imports', authenticate, requirePermission('residents:import'), csvImportRouter);

  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }));
  app.use(errorHandler);
  return app;
}
