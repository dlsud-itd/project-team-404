import express from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionService } from '../auth/session/session.service';
import { request } from '../../../tests/integration/helpers';

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
  taskStatus: {
    findFirst: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
  },
  task: { updateMany: vi.fn() },
}));

vi.mock('../../shared/db/prisma.client', () => ({
  prisma: {
    $transaction: mocks.transaction,
    taskStatus: mocks.taskStatus,
    task: mocks.task,
  },
}));

import { createStatusesRouter } from './statuses.routes';

const auth = { Authorization: 'Bearer token' };

function makeApp() {
  const sessionService = {
    verify: vi
      .fn()
      .mockResolvedValue({ userId: 'user-123', expiresAt: new Date() }),
  } as unknown as SessionService;
  const app = express();
  app.use(express.json());
  app.use('/api/statuses', createStatusesRouter(sessionService));
  return app;
}

describe('status category and default routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.transaction.mockImplementation(
      async (callback: (client: unknown) => Promise<unknown>) =>
        callback({
          taskStatus: mocks.taskStatus,
          task: mocks.task,
        })
    );
  });

  it('creates a status in the requested category without making it the default', async () => {
    const created = {
      id: 8,
      userId: 'user-123',
      name: 'Waiting',
      color: '#54A6A1',
      category: 'in_progress',
      isDefault: false,
      sortOrder: 3,
    };
    mocks.taskStatus.findFirst
      .mockResolvedValueOnce({ sortOrder: 2 })
      .mockResolvedValueOnce({ id: 3 });
    mocks.taskStatus.create.mockResolvedValue(created);

    const response = await request(makeApp(), '/api/statuses', {
      method: 'POST',
      headers: auth,
      body: { name: 'Waiting', color: '#54A6A1', category: 'in_progress' },
    });

    expect(response.status).toBe(201);
    expect(mocks.taskStatus.create).toHaveBeenCalledWith({
      data: {
        userId: 'user-123',
        name: 'Waiting',
        color: '#54A6A1',
        category: 'in_progress',
        isDefault: false,
        sortOrder: 3,
      },
    });
  });

  it('updates a status using its validated route ID and request body', async () => {
    const updated = {
      id: 2,
      userId: 'user-123',
      name: 'Waiting',
      color: '#54A6A1',
      category: 'todo',
      isDefault: false,
      sortOrder: 1,
      archivedAt: null,
      _count: { tasks: 0 },
    };
    mocks.taskStatus.updateMany.mockResolvedValue({ count: 1 });
    mocks.taskStatus.findFirst.mockResolvedValue(updated);

    const response = await request(makeApp(), '/api/statuses/2', {
      method: 'PUT',
      headers: auth,
      body: { name: 'Waiting', color: '#54A6A1' },
    });

    expect(response.status).toBe(200);
    expect(mocks.taskStatus.updateMany).toHaveBeenCalledWith({
      where: { id: 2, userId: 'user-123' },
      data: { name: 'Waiting', color: '#54A6A1' },
    });
    expect(response.body).toMatchObject({ id: 2, name: 'Waiting' });
  });

  it('persists the requested active status order', async () => {
    mocks.taskStatus.findMany.mockResolvedValue([{ id: 2 }, { id: 5 }]);
    mocks.taskStatus.updateMany.mockResolvedValue({ count: 1 });

    const response = await request(makeApp(), '/api/statuses/reorder', {
      method: 'PUT',
      headers: auth,
      body: { statusIds: [5, 2] },
    });

    expect(response.status).toBe(204);
    expect(mocks.taskStatus.updateMany).toHaveBeenNthCalledWith(1, {
      where: { id: 5, userId: 'user-123', archivedAt: null },
      data: { sortOrder: 0 },
    });
    expect(mocks.taskStatus.updateMany).toHaveBeenNthCalledWith(2, {
      where: { id: 2, userId: 'user-123', archivedAt: null },
      data: { sortOrder: 1 },
    });
  });

  it('rejects a stale status order without updating statuses', async () => {
    mocks.taskStatus.findMany.mockResolvedValue([{ id: 2 }, { id: 5 }]);

    const response = await request(makeApp(), '/api/statuses/reorder', {
      method: 'PUT',
      headers: auth,
      body: { statusIds: [5] },
    });

    expect(response.status).toBe(409);
    expect(mocks.taskStatus.updateMany).not.toHaveBeenCalled();
  });

  it('changes the default status only within the selected category', async () => {
    const updated = {
      id: 2,
      userId: 'user-123',
      name: 'Doing',
      color: null,
      category: 'todo',
      isDefault: true,
      sortOrder: 1,
      archivedAt: null,
      _count: { tasks: 0 },
    };
    mocks.taskStatus.findFirst
      .mockResolvedValueOnce({ id: 2, category: 'todo' })
      .mockResolvedValueOnce(updated);
    mocks.taskStatus.updateMany.mockResolvedValue({ count: 1 });
    mocks.taskStatus.update.mockResolvedValue(updated);

    const response = await request(makeApp(), '/api/statuses/2/default', {
      method: 'PUT',
      headers: auth,
      body: {},
    });

    expect(response.status).toBe(200);
    expect(mocks.taskStatus.updateMany).toHaveBeenCalledWith({
      where: { userId: 'user-123', category: 'todo', isDefault: true },
      data: { isDefault: false },
    });
    expect(mocks.taskStatus.update).toHaveBeenCalledWith({
      where: { id: 2 },
      data: { isDefault: true },
    });
  });

  it('prevents archiving the default status for a category', async () => {
    mocks.taskStatus.findFirst.mockResolvedValue({
      id: 1,
      userId: 'user-123',
      category: 'todo',
      isDefault: true,
      archivedAt: null,
    });

    const response = await request(makeApp(), '/api/statuses/1/archive', {
      method: 'PUT',
      headers: auth,
      body: { isArchived: true },
    });

    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ code: 'default-status-protected' });
    expect(mocks.task.updateMany).not.toHaveBeenCalled();
  });

  it('reassigns tasks to the active same-category default before archiving', async () => {
    const archived = {
      id: 2,
      name: 'Doing',
      color: null,
      category: 'todo',
      isDefault: false,
      sortOrder: 1,
      archivedAt: new Date('2026-12-02T00:00:00.000Z'),
      _count: { tasks: 0 },
    };
    mocks.taskStatus.findFirst
      .mockResolvedValueOnce({
        id: 2,
        userId: 'user-123',
        category: 'todo',
        isDefault: false,
        archivedAt: null,
      })
      .mockResolvedValueOnce({ id: 1 });
    mocks.task.updateMany.mockResolvedValue({ count: 3 });
    mocks.taskStatus.update.mockResolvedValue(archived);

    const response = await request(makeApp(), '/api/statuses/2/archive', {
      method: 'PUT',
      headers: auth,
      body: { isArchived: true },
    });

    expect(response.status).toBe(200);
    expect(mocks.task.updateMany).toHaveBeenCalledWith({
      where: { userId: 'user-123', statusId: 2 },
      data: { statusId: 1 },
    });
    expect(response.body).toMatchObject({
      id: 2,
      isArchived: true,
      isDefault: false,
    });
  });
});
