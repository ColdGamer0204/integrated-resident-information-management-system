import { Router } from 'express';
import { requirePermission } from '../../request-handler/index.js';
import { queryParam } from '../../shared/validation.js';
import { createAssessment, getAssessment, listAssessments, updateAssessment } from './service.js';

/** Mounted at /api/health-assessments behind authenticate + requirePermission('health-assessment:read'). */
export const healthAssessmentRouter = Router();
const canWrite = requirePermission('health-assessment:write');

healthAssessmentRouter.get('/', async (req, res) =>
  res.json(await listAssessments({ q: queryParam(req.query.q), residentId: queryParam(req.query.residentId) })),
);
healthAssessmentRouter.get('/:id', async (req, res) => res.json(await getAssessment(String(req.params.id))));
healthAssessmentRouter.post('/', canWrite, async (req, res) => res.status(201).json(await createAssessment(req.body, req.user!)));
healthAssessmentRouter.put('/:id', canWrite, async (req, res) => res.json(await updateAssessment(String(req.params.id), req.body, req.user!)));
