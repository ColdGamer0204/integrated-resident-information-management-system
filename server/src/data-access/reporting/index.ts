import { localCollection } from '../local-store.js';

/** Disaster/calamity records used to generate affected-resident listings (FR-008). */
export const disasterRepository = localCollection('disasters');
