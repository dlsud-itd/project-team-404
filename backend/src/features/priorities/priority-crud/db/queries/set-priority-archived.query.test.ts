import { beforeEach, describe, expect, it, vi } from 'vitest';

const tx = {
  priorityLevel: {
    findFirst: vi.fn(),
    count: vi.fn(),
    update: vi.fn(),
  },
  task: {
    updateMany: vi.fn(),
  },
};

vi.mock('../../../../../shared/db/prisma.client', () => ({
  prisma: {
    $transaction: vi.fn(async (callback: (client: typeof tx) => unknown) =>
      callback(tx)
    ),
  },
}));

import { DefaultPriorityArchiveError } from '../../errors/default-priority-archive.error';
import { setPriorityArchived } from './set-priority-archived.query';

const highPriority = {
  id: 1,
  userId: 'user-123',
  name: 'High',
  color: '#D84A4A',
  isDefault: false,
  sortOrder: 0,
  archivedAt: null as Date | null,
  createdAt: new Date(),
  updatedAt: new Date(),
  deletedAt: null,
};

const defaultPriority = {
  ...highPriority,
  id: 2,
  name: 'Medium',
  isDefault: true,
  sortOrder: 1,
};

describe('setPriorityArchived query', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('reassigns all tasks with the archived priority to the default priority', async () => {
    const archivedAt = new Date('2026-11-10T09:30:00.000Z');
    tx.priorityLevel.findFirst
      .mockResolvedValueOnce(highPriority)
      .mockResolvedValueOnce(defaultPriority);
    tx.priorityLevel.count.mockResolvedValue(2);
    tx.task.updateMany.mockResolvedValue({ count: 3 });
    tx.priorityLevel.update.mockResolvedValue({
      ...highPriority,
      archivedAt,
      _count: { tasks: 0 },
    });

    const result = await setPriorityArchived(1, 'user-123', true);

    expect(tx.task.updateMany).toHaveBeenCalledWith({
      where: { userId: 'user-123', priorityId: 1, deletedAt: null },
      data: { priorityId: 2, updatedAt: expect.any(Date) },
    });
    expect(result?.archivedAt).toEqual(archivedAt);
  });

  it('refuses to archive the default priority', async () => {
    tx.priorityLevel.findFirst.mockResolvedValueOnce(defaultPriority);

    await expect(setPriorityArchived(2, 'user-123', true)).rejects.toThrow(
      DefaultPriorityArchiveError
    );
    expect(tx.task.updateMany).not.toHaveBeenCalled();
  });

  it('does not reassign tasks when restoring a priority', async () => {
    tx.priorityLevel.findFirst.mockResolvedValueOnce({
      ...highPriority,
      archivedAt: new Date(),
    });
    tx.priorityLevel.update.mockResolvedValue({
      ...highPriority,
      archivedAt: null,
      _count: { tasks: 0 },
    });

    await setPriorityArchived(1, 'user-123', false);

    expect(tx.task.updateMany).not.toHaveBeenCalled();
  });
});
