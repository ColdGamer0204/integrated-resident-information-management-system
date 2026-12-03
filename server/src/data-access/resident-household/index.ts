import { collection } from '../supabase-store.js';

/**
 * Resident & household repositories (Data Access tier). Backed by Supabase tables when the server
 * has Supabase keys (database/migrations/0001), otherwise by the temporary local JSON store.
 */
export const residentRepository = collection('residents', 'residents');
export const statusHistoryRepository = collection('statusHistory', 'resident_status_history');
export const householdRepository = collection('households', 'households');
export const householdMembershipRepository = collection('householdMemberships', 'household_memberships');
