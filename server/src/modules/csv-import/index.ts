import { Router } from 'express';
import { previewImport, runImport } from './service.js';

/** Mounted at /api/imports behind authenticate + requirePermission('residents:import') (Administrator only). */
export const csvImportRouter = Router();

csvImportRouter.post('/csv/preview', async (req, res) => res.json(await previewImport(req.body, req.user!)));
csvImportRouter.post('/csv', async (req, res) => res.json(await runImport(req.body, req.user!)));
