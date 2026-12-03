import { collection } from '../supabase-store.js';

/**
 * Health records repositories — sensitive data (NFR-003, BR-005). Only the health-assessment and
 * maternal-health modules may import this file. In Supabase these tables have RLS on with no
 * policies (0002_security.sql): only the server's service role can read them.
 */
export const healthAssessmentRepository = collection('healthAssessments', 'health_assessments');
export const pregnancyRepository = collection('pregnancies', 'pregnancies');
export const prenatalVisitRepository = collection('prenatalVisits', 'prenatal_visits');
