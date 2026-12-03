import type { NextFunction, Request, Response } from 'express';
import { getSupabaseAdmin } from '../data-access/supabase-client.js';
import { demoSessionRepository } from '../data-access/user-role-audit/index.js';
import { authMode } from '../shared/config.js';
import { AppError } from '../shared/errors.js';
import { hasPermission, isRole, type Permission, type Role } from '../shared/permissions.js';

/**
 * Application Request Handler (LW9 finding F1): the single place where every
 * protected request is authenticated and authorized before reaching a module.
 * Holds no domain rules.
 */

export interface AuthUser {
  id: string;
  email: string | undefined;
  role: Role | null;
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthUser;
  }
}

/** Verifies the bearer token (Supabase access token, or a demo session in development) — NFR-002. */
export async function authenticate(req: Request, res: Response, next: NextFunction) {
  const mode = authMode();
  if (mode === 'disabled') {
    return res.status(503).json({ error: 'Authentication service is not configured.' });
  }
  const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return res.status(401).json({ error: 'Please sign in to continue.' });
  const expired = () => res.status(401).json({ error: 'Your session has expired. Please sign in again.' });

  if (mode === 'demo') {
    const session = await demoSessionRepository.get(token);
    if (!session || session.expiresAt < new Date().toISOString()) return expired();
    req.user = { id: session.userId, email: session.email, role: isRole(session.role) ? session.role : null };
    return next();
  }

  const { data, error } = await getSupabaseAdmin().auth.getUser(token);
  if (error || !data.user) return expired();

  // Role lives in app_metadata: only the server (service role) can set it, users cannot edit it.
  const role = data.user.app_metadata?.role;
  req.user = { id: data.user.id, email: data.user.email, role: isRole(role) ? role : null };
  next();
}

/** Denies the request unless the signed-in user's role grants the permission — FR-015, NFR-003. */
export function requirePermission(permission: Permission) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!hasPermission(req.user?.role, permission)) {
      return res.status(403).json({ error: 'You do not have permission to access this record.' });
    }
    next();
  };
}

/** Logs server-side and never leaks raw database/credential errors to the client (FR-017). */
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    return res.status(err.status).json({ error: err.message, fields: err.fields });
  }
  if ((err as { type?: string }).type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'The request could not be read. Please try again.' });
  }
  console.error(err);
  res.status(500).json({ error: 'Something went wrong. The record was not saved. Please try again.' });
}
