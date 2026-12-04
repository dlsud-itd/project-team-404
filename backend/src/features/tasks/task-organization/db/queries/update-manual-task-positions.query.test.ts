import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TaskNotFoundError } from '../../../task-crud/errors/task-not-found.error';
import { TaskReorderConflictError } from '../../errors/task-reorder-conflict.error';

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
}));

vi.mock('../../../../../shared/db/prisma.client', () => ({
  prisma: { $transaction: mocks.transaction },
}));

import { updateManualTaskPositions } from './update-manual-task-positions.query';

describe('updateManualTaskPositions', () => {
  const transaction = {
    task: {
      findMany: vi.fn(),
      updateMany: vi.fn(),
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.transaction.mockImplementation(
      async (callback: (client: typeof transaction) => Promise<unknown>) =>
        callback(transaction)
    );
    transaction.task.findMany.mockResolvedValue([{ id: 2 }, { id: 1 }]);
    transaction.task.updateMany.mockResolvedValue({ count: 1 });
  });

  it('persists the requested order across all active tasks for the user', async () => {
    await expect(updateManualTaskPositions([1, 2], 'user-1')).resolves.toEqual([
      { taskId: 1, position: 1 },
      { taskId: 2, position: 2 },
    ]);

    expect(transaction.task.findMany).toHaveBeenCalledWith({
      where: {
        userId: 'user-1',
        deletedAt: null,
        archivedAt: null,
        isDone: false,
      },
      orderBy: [{ manualPosition: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
      select: { id: true },
    });
    expect(transaction.task.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ userId: 'user-1' }),
        data: { manualPosition: 1 },
      })
    );
  });

  it('rejects unknown task IDs and incomplete global orders', async () => {
    await expect(
      updateManualTaskPositions([1, 9], 'user-1')
    ).rejects.toBeInstanceOf(TaskNotFoundError);
    await expect(
      updateManualTaskPositions([1], 'user-1')
    ).rejects.toBeInstanceOf(TaskReorderConflictError);
    expect(transaction.task.updateMany).not.toHaveBeenCalled();
  });
});
