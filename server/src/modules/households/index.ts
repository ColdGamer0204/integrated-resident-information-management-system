import { Router } from 'express';
import { requirePermission } from '../../request-handler/index.js';
import { paged, queryParam } from '../../shared/validation.js';
import { addMember, createHousehold, getHousehold, listHouseholds, removeMember, updateHousehold, updateMember } from './service.js';

/** Mounted at /api/households behind authenticate + requirePermission('households:read'). */
export const householdsRouter = Router();
const canWrite = requirePermission('households:write');

householdsRouter.get('/', async (req, res) =>
  res.json(paged(await listHouseholds({ q: queryParam(req.query.q), purok: queryParam(req.query.purok) }), req.query)),
);
householdsRouter.get('/:id', async (req, res) => res.json(await getHousehold(String(req.params.id))));
householdsRouter.post('/', canWrite, async (req, res) => res.status(201).json(await createHousehold(req.body, req.user!)));
householdsRouter.put('/:id', canWrite, async (req, res) => res.json(await updateHousehold(String(req.params.id), req.body, req.user!)));
householdsRouter.post('/:id/members', canWrite, async (req, res) => res.json(await addMember(String(req.params.id), req.body, req.user!)));
householdsRouter.put('/:id/members/:residentId', canWrite, async (req, res) =>
  res.json(await updateMember(String(req.params.id), String(req.params.residentId), req.body, req.user!)),
);
householdsRouter.delete('/:id/members/:residentId', canWrite, async (req, res) =>
  res.json(await removeMember(String(req.params.id), String(req.params.residentId), req.user!)),
);
