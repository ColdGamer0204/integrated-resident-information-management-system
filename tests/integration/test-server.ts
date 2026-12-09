import { rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * Starts the real Express app on a random port against a throw-away copy of the fictional seed
 * data, in demo auth mode, and signs in one session per demo role.
 */
export async function startTestServer(startingData?: object) {
  const dataFile = join(tmpdir(), `irims-test-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.json`);
  if (startingData) writeFileSync(dataFile, JSON.stringify(startingData)); // otherwise the store seeds itself from the sample data
  process.env.IRIMS_DATA_FILE = dataFile;
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;

  const { createApp } = await import('../../server/src/app');
  const server = createApp().listen(0);
  // A slow synchronous test can outlast Node's 5 s keep-alive; the next request would then reuse a
  // socket the server is closing (ECONNRESET). Keep idle sockets open longer than any test.
  server.keepAliveTimeout = 60_000;
  await new Promise((r) => server.once('listening', r));
  const base = `http://localhost:${(server.address() as AddressInfo).port}`;
  const tokens: Record<string, string> = {};

  async function call(role: string | null, method: string, path: string, body?: unknown, token?: string) {
    const auth = token ?? (role ? tokens[role] : undefined);
    const res = await fetch(`${base}/api${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: `Bearer ${auth}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
  }

  for (const role of ['admin', 'personnel', 'health']) {
    tokens[role] = (await call(null, 'POST', '/auth/demo-login', { role })).body.token;
  }

  return {
    call,
    close() {
      server.close();
      rmSync(dataFile, { force: true });
    },
  };
}
