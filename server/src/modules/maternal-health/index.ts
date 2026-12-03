import { Router } from 'express';
import { requirePermission } from '../../request-handler/index.js';
import { queryParam } from '../../shared/validation.js';
import { addPrenatalVisit, changePregnancyStatus, createPregnancy, getPregnancy, listPregnancies, updatePregnancy } from './service.js';

/** Mounted at /api/pregnancies behind authenticate + requirePermission('maternal-health:read'). */
export const maternalHealthRouter = Router();
const canWrite = requirePermission('maternal-health:write');

maternalHealthRouter.get('/', async (req, res) =>
  res.json(await listPregnancies({ q: queryParam(req.query.q), status: queryParam(req.query.status) })),
);
maternalHealthRouter.get('/:id', async (req, res) => res.json(await getPregnancy(String(req.params.id))));
maternalHealthRouter.post('/', canWrite, async (req, res) => res.status(201).json(await createPregnancy(req.body, req.user!)));
maternalHealthRouter.put('/:id', canWrite, async (req, res) => res.json(await updatePregnancy(String(req.params.id), req.body, req.user!)));
maternalHealthRouter.post('/:id/status', canWrite, async (req, res) => res.json(await changePregnancyStatus(String(req.params.id), req.body, req.user!)));
maternalHealthRouter.post('/:id/visits', canWrite, async (req, res) => res.json(await addPrenatalVisit(String(req.params.id), req.body, req.user!)));
