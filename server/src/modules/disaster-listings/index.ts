import { Router } from 'express';
import { requirePermission } from '../../request-handler/index.js';
import { queryParam } from '../../shared/validation.js';
import { createDisaster, getDisaster, listDisasters, updateDisaster } from './service.js';

/** Mounted at /api/disasters behind authenticate + requirePermission('disaster-listings:read'). */
export const disasterListingsRouter = Router();
const canWrite = requirePermission('disaster-listings:write');

disasterListingsRouter.get('/', async (req, res) =>
  res.json(await listDisasters({ q: queryParam(req.query.q), type: queryParam(req.query.type) })),
);
disasterListingsRouter.get('/:id', async (req, res) => res.json(await getDisaster(String(req.params.id))));
disasterListingsRouter.post('/', canWrite, async (req, res) => res.status(201).json(await createDisaster(req.body, req.user!)));
disasterListingsRouter.put('/:id', canWrite, async (req, res) => res.json(await updateDisaster(String(req.params.id), req.body, req.user!)));
