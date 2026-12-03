import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import { demoSessionRepository } from '../../data-access/user-role-audit/index.js';
import { authenticate } from '../../request-handler/index.js';
import { authMode } from '../../shared/config.js';
import { AppError } from '../../shared/errors.js';
import { isRole, ROLE_PERMISSIONS } from '../../shared/permissions.js';

/** Authentication module: sign-in mode, the signed-in user's role/permissions, and demo sign-in. */
export const authenticationRouter = Router();

/**
 * DEVELOPMENT-ONLY demo accounts, used when Supabase is not configured.
 * No password: anyone who can reach the dev server can sign in as any role. Not for real data.
 */
export const DEMO_ACCOUNTS = [
  { userId: 'demo-admin', email: 'admin@demo.irims.local', role: 'admin', label: 'Administrator' },
  { userId: 'demo-personnel', email: 'staff@demo.irims.local', role: 'personnel', label: 'Barangay Staff' },
  { userId: 'demo-health', email: 'health@demo.irims.local', role: 'health', label: 'Health Personnel' },
] as const;

const DEMO_SESSION_HOURS = 12;

authenticationRouter.get('/config', (_req, res) => {
  const mode = authMode();
  res.json({ mode, demoAccounts: mode === 'demo' ? DEMO_ACCOUNTS : [] });
});

authenticationRouter.post('/demo-login', async (req, res) => {
  if (authMode() !== 'demo') throw new AppError(404, 'Demo sign-in is not available.');
  const role = req.body?.role;
  const account = DEMO_ACCOUNTS.find((a) => a.role === role);
  if (!isRole(role) || !account) throw new AppError(400, 'Choose a demo account.');

  const token = randomBytes(24).toString('hex');
  await demoSessionRepository.insert({
    id: token,
    userId: account.userId,
    email: account.email,
    role: account.role,
    expiresAt: new Date(Date.now() + DEMO_SESSION_HOURS * 3600_000).toISOString(),
  });
  res.json({ token });
});

authenticationRouter.post('/logout', authenticate, async (req, res) => {
  const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  if (authMode() === 'demo' && token) await demoSessionRepository.remove(token);
  res.json({ ok: true });
});

authenticationRouter.get('/me', authenticate, (req, res) => {
  const user = req.user!;
  res.json({
    id: user.id,
    email: user.email,
    role: user.role,
    permissions: user.role ? ROLE_PERMISSIONS[user.role] : [],
  });
});
