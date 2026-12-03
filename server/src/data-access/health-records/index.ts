import { localCollection } from '../local-store.js';

/**
 * Health records repositories — sensitive data (NFR-003, BR-005). Only the health-assessment and
 * maternal-health modules may import this file.
 * SUPABASE: back these with tables protected by row-level security as well as server checks.
 */
export const healthAssessmentRepository = localCollection('healthAssessments');
export const pregnancyRepository = localCollection('pregnancies');
export const prenatalVisitRepository = localCollection('prenatalVisits');
