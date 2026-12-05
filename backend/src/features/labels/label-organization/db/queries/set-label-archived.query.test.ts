import { beforeEach, describe, expect, it, vi } from 'vitest';

const tx = {
  label: {
    updateMany: vi.fn(),
    findFirst: vi.fn(),
  },
  taskLabel: {
    deleteMany: vi.fn(),
  },
};

vi.mock('../../../../../shared/db/prisma.client', () => ({
  prisma: {
    $transaction: vi.fn(async (callback: (client: typeof tx) => unknown) =>
      callback(tx)
    ),
  },
}));

import { setLabelArchived } from './set-label-archived.query';

const archivedLabel = {
  id: 3,
  userId: 'user-123',
  name: 'Work',
  color: null,
  sortOrder: 0,
  archivedAt: new Date('2026-11-10T09:30:00.000Z'),
  createdAt: new Date(),
  updatedAt: new Date(),
  _count: { taskLabels: 0 },
};

describe('setLabelArchived query', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('archives the label and removes it from all assigned tasks', async () => {
    tx.label.updateMany.mockResolvedValue({ count: 1 });
    tx.label.findFirst
      .mockResolvedValueOnce(archivedLabel)
      .mockResolvedValueOnce(archivedLabel);
    tx.taskLabel.deleteMany.mockResolvedValue({ count: 2 });

    const result = await setLabelArchived(3, 'user-123', true);

    expect(tx.taskLabel.deleteMany).toHaveBeenCalledWith({
      where: {
        labelId: 3,
        task: { userId: 'user-123' },
      },
    });
    expect(result?._count.taskLabels).toBe(0);
  });

  it('does not delete task labels when restoring a label', async () => {
    const activeLabel = { ...archivedLabel, archivedAt: null };
    tx.label.updateMany.mockResolvedValue({ count: 1 });
    tx.label.findFirst
      .mockResolvedValueOnce(activeLabel)
      .mockResolvedValueOnce(activeLabel);

    const result = await setLabelArchived(3, 'user-123', false);

    expect(tx.taskLabel.deleteMany).not.toHaveBeenCalled();
    expect(result?.archivedAt).toBeNull();
  });
});
