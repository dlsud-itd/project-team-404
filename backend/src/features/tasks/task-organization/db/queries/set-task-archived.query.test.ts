import { beforeEach, describe, expect, it, vi } from 'vitest';

const tx = {
  task: {
    findFirst: vi.fn(),
    updateMany: vi.fn(),
  },
  project: {
    findFirst: vi.fn(),
  },
};

vi.mock('../../../../../shared/db/prisma.client', () => ({
  prisma: {
    $transaction: vi.fn(async (callback: (client: typeof tx) => unknown) =>
      callback(tx)
    ),
  },
}));

import { setTaskArchived } from './set-task-archived.query';

const baseTask = {
  id: 10,
  userId: 'user-123',
  projectId: 7,
  archivedAt: new Date('2026-11-10T09:30:00.000Z') as Date | null,
  deletedAt: null,
};

describe('setTaskArchived query', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('moves a restored task to the Inbox when its project is still archived', async () => {
    tx.task.findFirst
      .mockResolvedValueOnce({
        ...baseTask,
        project: { id: 7, isArchived: true, deletedAt: null },
      })
      .mockResolvedValueOnce({
        ...baseTask,
        projectId: 1,
        archivedAt: null,
      });
    tx.project.findFirst.mockResolvedValueOnce({ id: 1 });
    tx.task.updateMany.mockResolvedValueOnce({ count: 1 });

    const result = await setTaskArchived(10, 'user-123', false);

    expect(tx.project.findFirst).toHaveBeenCalledWith({
      where: { userId: 'user-123', isInbox: true, deletedAt: null },
      select: { id: true },
    });
    expect(tx.task.updateMany).toHaveBeenCalledWith({
      where: { id: 10, userId: 'user-123', deletedAt: null },
      data: { archivedAt: null, projectId: 1 },
    });
    expect(result?.projectId).toBe(1);
    expect(result?.archivedAt).toBeNull();
  });

  it('keeps the original project when restoring a task whose project is active', async () => {
    tx.task.findFirst
      .mockResolvedValueOnce({
        ...baseTask,
        project: { id: 7, isArchived: false, deletedAt: null },
      })
      .mockResolvedValueOnce({
        ...baseTask,
        projectId: 7,
        archivedAt: null,
      });
    tx.task.updateMany.mockResolvedValueOnce({ count: 1 });

    const result = await setTaskArchived(10, 'user-123', false);

    expect(tx.project.findFirst).not.toHaveBeenCalled();
    expect(tx.task.updateMany).toHaveBeenCalledWith({
      where: {
        id: 10,
        userId: 'user-123',
        deletedAt: null,
        archivedAt: { not: null },
      },
      data: { archivedAt: null },
    });
    expect(result?.projectId).toBe(7);
  });
});
