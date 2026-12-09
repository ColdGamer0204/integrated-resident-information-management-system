import type { AuthUser } from '../../request-handler/index.js';
import type { ActivityEntry } from '../../shared/types.js';
import { newId, nowIso } from '../../shared/ids.js';
import { localCollection } from '../local-store.js';
import { collection } from '../supabase-store.js';

/** Audit trail (NFR-008) and development-only demo sessions. */
const activities = collection('activities', 'activity_log');
// Demo sessions only exist in development demo mode, so they always stay in the local store.
export const demoSessionRepository = localCollection('sessions');

export const activityRepository = {
  list: activities.list,
  /** Stores a ready-made entry (bulk CSV import). */
  add: activities.insert,
  async record(
    user: AuthUser,
    action: string,
    entityType: ActivityEntry['entityType'],
    entityId: string,
    summary: string,
    sensitive = false,
  ) {
    return activities.insert({
      id: newId('act'),
      at: nowIso(),
      userEmail: user.email ?? user.id,
      action,
      entityType,
      entityId,
      summary,
      sensitive,
    });
  },
};
