import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ transaction: vi.fn() }));

vi.mock('../../../../../shared/db/prisma.client', () => ({
  prisma: { $transaction: mocks.transaction },
}));

import { updateTaskSchedule } from './update-task-schedule.query';

describe('updateTaskSchedule', () => {
  const task = {
    id: 8,
    userId: 'user-1',
    recurrence: 'monthly',
    recurrenceDays: [1],
    recurrenceInterval: 1,
    recurrenceEndDate: null,
    recurrenceSeriesId: 'old-series',
    recurrenceAnchorDate: new Date('2026-10-01T00:00:00.000Z'),
    scheduledDate: new Date('2026-11-15T00:00:00.000Z'),
    dueDate: null,
  };
  const transaction = {
    task: {
      findFirst: vi.fn(),
      updateMany: vi.fn(),
      update: vi.fn(),
    },
    user: {
      findUnique: vi.fn().mockResolvedValue({ timezone: 'Asia/Manila' }),
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-30T11:00:00.000Z'));
    mocks.transaction.mockImplementation(
      async (callback: (client: typeof transaction) => Promise<unknown>) =>
        callback(transaction)
    );
    transaction.task.findFirst
      .mockResolvedValueOnce(task)
      .mockResolvedValueOnce({
        ...task,
        recurrenceDays: [15],
        recurrenceInterval: 2,
      });
  });

  afterEach(() => vi.useRealTimers());

  it('resets the series and removes sibling instances when its rule changes', async () => {
    await updateTaskSchedule(8, 'user-1', {
      recurrence: 'monthly',
      recurrenceDays: [15],
      recurrenceInterval: 2,
    });

    expect(transaction.task.updateMany).toHaveBeenCalledWith({
      where: {
        recurrenceSeriesId: 'old-series',
        id: { not: 8 },
        deletedAt: null,
      },
      data: { deletedAt: expect.any(Date) },
    });
    expect(transaction.task.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          recurrenceDays: [15],
          recurrenceInterval: 2,
          recurrenceAnchorDate: new Date('2026-11-01T00:00:00.000Z'),
          recurrenceSeriesId: expect.not.stringMatching('old-series'),
        }),
      })
    );
  });

  it('keeps only the edited occurrence when its scheduled date changes', async () => {
    transaction.task.findFirst
      .mockReset()
      .mockResolvedValueOnce(task)
      .mockResolvedValueOnce({
        ...task,
        scheduledDate: new Date('2026-12-01T00:00:00.000Z'),
      });

    await updateTaskSchedule(8, 'user-1', { scheduledDate: '2026-12-01' });

    expect(transaction.task.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          recurrenceSeriesId: 'old-series',
          id: { not: 8 },
        }),
      })
    );
    expect(transaction.task.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          scheduledDate: new Date('2026-12-01T00:00:00.000Z'),
        }),
      })
    );
  });
});
