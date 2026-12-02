import { beforeEach, describe, expect, it, vi } from 'vitest';

const tx = {
  label: {
    findMany: vi.fn(),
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

import { InvalidLabelOrderError } from '../../errors/invalid-label-order.error';
import { reorderLabels } from './reorder-labels.query';

describe('reorderLabels query', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('updates active labels in the requested order and keeps archived labels after them', async () => {
    tx.label.findMany.mockResolvedValue([
      { id: 1, sortOrder: 0, archivedAt: null },
      { id: 2, sortOrder: 1, archivedAt: null },
      { id: 3, sortOrder: 2, archivedAt: new Date() },
    ]);

    await expect(reorderLabels('user-1', [2, 1])).resolves.toEqual([2, 1]);

    expect(tx.label.updateMany).toHaveBeenNthCalledWith(1, {
      where: { id: 2, userId: 'user-1' },
      data: { sortOrder: 0 },
    });
    expect(tx.label.updateMany).toHaveBeenNthCalledWith(2, {
      where: { id: 1, userId: 'user-1' },
      data: { sortOrder: 1 },
    });
    expect(tx.label.updateMany).toHaveBeenNthCalledWith(3, {
      where: { id: 3, userId: 'user-1' },
      data: { sortOrder: 2 },
    });
  });

  it('rejects duplicate or incomplete active label orders', async () => {
    tx.label.findMany.mockResolvedValue([
      { id: 1, sortOrder: 0, archivedAt: null },
      { id: 2, sortOrder: 1, archivedAt: null },
    ]);

    await expect(reorderLabels('user-1', [1, 1])).rejects.toBeInstanceOf(
      InvalidLabelOrderError
    );
    await expect(reorderLabels('user-1', [1])).rejects.toBeInstanceOf(
      InvalidLabelOrderError
    );
    expect(tx.label.updateMany).not.toHaveBeenCalled();
  });
});
