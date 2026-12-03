import { isSupabaseConfigured } from '../../shared/config.js';
import { localCollection } from '../local-store.js';
import { supabaseDisasterCollection } from '../supabase-store.js';

/** Disaster/calamity records used to generate affected-resident listings (FR-008). */
export const disasterRepository = isSupabaseConfigured() ? supabaseDisasterCollection() : localCollection('disasters');
