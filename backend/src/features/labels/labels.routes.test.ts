import express from 'express';
import { describe, expect, it, vi } from 'vitest';
import type { SessionService } from '../auth/session/session.service';
import { request } from '../../../tests/integration/helpers';
import { createLabelsRouter } from './labels.routes';

vi.mock('./label-organization/db/queries/reorder-labels.query', () => ({
  reorderLabels: vi.fn(async (_userId: string, labelIds: number[]) => labelIds),
}));
vi.mock('../../shared/db/prisma.client', () => ({ prisma: {} }));

function makeApp() {
  const sessionService = {
    verify: vi
      .fn()
      .mockResolvedValue({ userId: 'user-123', expiresAt: new Date() }),
  } as unknown as SessionService;
  const app = express();
  app.use(express.json());
  app.use('/api/labels', createLabelsRouter(sessionService));
  return app;
}

const auth = { Authorization: 'Bearer token' };

describe('labels routes', () => {
  it('routes PUT /reorder to the reorder endpoint before the label-id route', async () => {
    const app = makeApp();

    const response = await request(app, '/api/labels/reorder', {
      method: 'PUT',
      headers: auth,
      body: { labelIds: [4, 2, 8] },
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ labelIds: [4, 2, 8] });
  });

  it('rejects malformed reorder requests', async () => {
    const response = await request(makeApp(), '/api/labels/reorder', {
      method: 'PUT',
      headers: auth,
      body: { labelIds: [] },
    });

    expect(response.status).toBe(400);
  });
});
