import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
}));

vi.mock('../../../../../shared/db/prisma.client', () => ({
  prisma: { $transaction: mocks.transaction },
}));

import { InvalidPriorityOrderError } from '../../errors/invalid-priority-order.error';
import { reorderPriorities } from './reorder-priorities.query';

describe('reorderPriorities', () => {
  const priorities = [
    { id: 11, sortOrder: 0, deletedAt: null },
    { id: 12, sortOrder: 2, deletedAt: null },
    { id: 13, sortOrder: 1, deletedAt: new Date('2026-01-01') },
  ];
  const transaction = {
    priorityLevel: {
      findMany: vi.fn(),
      update: vi.fn(),
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.transaction.mockImplementation(
      async (callback: (client: typeof transaction) => Promise<unknown>) =>
        callback(transaction)
    );
    transaction.priorityLevel.findMany.mockResolvedValue(priorities);
    transaction.priorityLevel.update.mockImplementation(
      async ({
        where,
        data,
      }: {
        where: { id: number };
        data: { sortOrder: number };
      }) => ({
        ...priorities.find(({ id }) => id === where.id),
        ...data,
        _count: { tasks: 0 },
      })
    );
  });

  it('moves rows to unused slots before assigning the requested order', async () => {
    await expect(reorderPriorities('user-1', [12, 11])).resolves.toMatchObject([
      { id: 12, sortOrder: 1 },
      { id: 11, sortOrder: 2 },
    ]);

    expect(transaction.priorityLevel.findMany).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
      select: { id: true, sortOrder: true, deletedAt: true },
    });
    expect(transaction.priorityLevel.update).toHaveBeenCalledTimes(6);
    expect(transaction.priorityLevel.update).toHaveBeenNthCalledWith(1, {
      where: { id: 11, userId: 'user-1' },
      data: { sortOrder: -1 },
    });
    expect(transaction.priorityLevel.update).toHaveBeenNthCalledWith(4, {
      where: { id: 12, userId: 'user-1' },
      data: { sortOrder: 1 },
      include: { _count: { select: { tasks: true } } },
    });
    expect(transaction.priorityLevel.update).toHaveBeenNthCalledWith(6, {
      where: { id: 13, userId: 'user-1' },
      data: { sortOrder: 3 },
      include: { _count: { select: { tasks: true } } },
    });
  });

  it('rejects duplicate, missing, or unowned IDs without changing sort order', async () => {
    for (const ids of [[11, 11], [11], [11, 12, 99]]) {
      await expect(reorderPriorities('user-1', ids)).rejects.toBeInstanceOf(
        InvalidPriorityOrderError
      );
    }

    expect(transaction.priorityLevel.update).not.toHaveBeenCalled();
  });
});
