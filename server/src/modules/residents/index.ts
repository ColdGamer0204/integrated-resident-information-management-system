import { Router } from 'express';
import { requirePermission } from '../../request-handler/index.js';
import { paged, queryParam } from '../../shared/validation.js';
import { changeResidentStatus, correctResidentStatus, getResident, listResidents, registerResident, updateResident } from './service.js';

/** Mounted at /api/residents behind authenticate + requirePermission('residents:read'). No delete route (BR-002). */
export const residentsRouter = Router();
const canWrite = requirePermission('residents:write');

residentsRouter.get('/', async (req, res) => {
  const { q, purok, status, sex, education, household } = req.query;
  res.json(
    paged(await listResidents({
      q: queryParam(q),
      purok: queryParam(purok),
      status: queryParam(status),
      sex: queryParam(sex),
      education: queryParam(education),
      household: queryParam(household),
    }), req.query),
  );
});
residentsRouter.get('/:id', async (req, res) => res.json(await getResident(String(req.params.id))));
residentsRouter.post('/', canWrite, async (req, res) => res.status(201).json(await registerResident(req.body, req.user!)));
residentsRouter.put('/:id', canWrite, async (req, res) => res.json(await updateResident(String(req.params.id), req.body, req.user!)));
residentsRouter.post('/:id/status', canWrite, async (req, res) =>
  res.json(await changeResidentStatus(String(req.params.id), req.body, req.user!)),
);
residentsRouter.post('/:id/status-correction', requirePermission('residents:correct-status'), async (req, res) =>
  res.json(await correctResidentStatus(String(req.params.id), req.body, req.user!)),
);
