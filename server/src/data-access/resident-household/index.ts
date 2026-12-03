import { localCollection } from '../local-store.js';

/**
 * Resident & household repositories (Data Access tier).
 * SUPABASE: replace each localCollection(...) with a repository that queries the
 * `residents`, `resident_status_history`, `households` and `household_memberships` tables and keeps the same method names.
 */
export const residentRepository = localCollection('residents');
export const statusHistoryRepository = localCollection('statusHistory');
export const householdRepository = localCollection('households');
export const householdMembershipRepository = localCollection('householdMemberships');
