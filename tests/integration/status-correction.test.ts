import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestServer } from './test-server';

// OI-15 controlled status correction (FR-006, BR-002, NFR-008). Fictional sample data only.
let t: Awaited<ReturnType<typeof startTestServer>>;
beforeAll(async () => {
  t = await startTestServer();
});
afterAll(() => t.close());

type History = { fromStatus: string | null; toStatus: string; reason: string; recordedBy: string; isCorrection?: boolean; effectiveDate: string }[];

describe('resident status correction', () => {
  const id = 'res-0002'; // Lorna B. Villanueva, active, HH-0001

  it('starts with nothing to correct after registration only', async () => {
    const r = await t.call('admin', 'GET', `/residents/${id}`);
    expect(r.body.correctableTo).toBeNull();
    const res = await t.call('admin', 'POST', `/residents/${id}/status-correction`, { correctedStatus: 'active', reason: 'Test' });
    expect(res.status).toBe(400);
  });

  it('a mistaken deceased status cannot be changed through the normal status update', async () => {
    const marked = await t.call('personnel', 'POST', `/residents/${id}/status`, { status: 'deceased', effectiveDate: '2026-11-30', reason: 'Entered on the wrong resident' });
    expect(marked.body.status).toBe('deceased');
    expect(marked.body.correctableTo).toBe('active');

    const normal = await t.call('personnel', 'POST', `/residents/${id}/status`, { status: 'active', effectiveDate: '2026-12-01' });
    expect(normal.status).toBe(400);
  });

  it('denies the correction to roles without residents:correct-status', async () => {
    for (const role of ['personnel', 'health']) {
      const res = await t.call(role, 'POST', `/residents/${id}/status-correction`, { correctedStatus: 'active', reason: 'Wrong resident' });
      expect(res.status).toBe(403);
    }
    expect((await t.call(null, 'POST', `/residents/${id}/status-correction`, { correctedStatus: 'active', reason: 'x' })).status).toBe(401);
  });

  it('requires a reason and only restores the status before the last change', async () => {
    const noReason = await t.call('admin', 'POST', `/residents/${id}/status-correction`, { correctedStatus: 'active', reason: '  ' });
    expect(noReason.status).toBe(400);
    expect(noReason.body.fields.reason).toMatch(/required/);

    const wrongTarget = await t.call('admin', 'POST', `/residents/${id}/status-correction`, { correctedStatus: 'transferred-out', reason: 'Wrong resident' });
    expect(wrongTarget.status).toBe(400);
    expect(wrongTarget.body.fields.correctedStatus).toMatch(/active/);

    expect((await t.call('admin', 'GET', `/residents/${id}`)).body.status).toBe('deceased'); // unchanged after rejected attempts
  });

  it('corrects the status and records previous/corrected status, date and acting user without deleting history', async () => {
    const res = await t.call('admin', 'POST', `/residents/${id}/status-correction`, { correctedStatus: 'active', reason: 'Death was recorded on the wrong resident (ref. SAMPLE-123)' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('active');

    const h = res.body.statusHistory as History;
    expect(h).toHaveLength(3); // registration, mistaken change, correction — nothing removed
    expect(h[0]).toMatchObject({
      fromStatus: 'deceased',
      toStatus: 'active',
      isCorrection: true,
      recordedBy: 'admin@demo.irims.local',
      reason: 'Death was recorded on the wrong resident (ref. SAMPLE-123)',
    });
    expect(h[0].effectiveDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(h[1]).toMatchObject({ fromStatus: 'active', toStatus: 'deceased' });
    expect(h[2]).toMatchObject({ fromStatus: null, toStatus: 'active' });
    expect(res.body.correctableTo).toBeNull();
  });

  it('cannot correct a correction, and normal lifecycle changes continue afterwards', async () => {
    expect((await t.call('admin', 'POST', `/residents/${id}/status-correction`, { correctedStatus: 'deceased', reason: 'Undo' })).status).toBe(400);

    const moved = await t.call('personnel', 'POST', `/residents/${id}/status`, { status: 'transferred-out', effectiveDate: '2026-12-01', reason: 'Moved' });
    expect(moved.body.status).toBe('transferred-out');
    expect(moved.body.correctableTo).toBe('active');
    expect(moved.body.statusHistory).toHaveLength(4);
  });

  it('logs the correction in the activity trail', async () => {
    const dash = await t.call('admin', 'GET', '/dashboard');
    expect(dash.body.recentActivities.some((a: { action: string }) => a.action === 'Corrected status from deceased to active')).toBe(true);
  });

  it('allows correcting a seeded deceased resident back to active', async () => {
    const r = await t.call('admin', 'GET', '/residents/res-0005');
    expect(r.body.correctableTo).toBe('active');
  });
});
