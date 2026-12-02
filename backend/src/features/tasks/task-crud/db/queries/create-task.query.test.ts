import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
  findPriority: vi.fn(),
}));

vi.mock('../../../../../shared/db/prisma.client', () => ({
  prisma: {
    $transaction: mocks.transaction,
    priorityLevel: { findFirst: mocks.findPriority },
  },
}));

import { createTask } from './create-task.query';

describe('createTask', () => {
  const transaction = {
    task: {
      aggregate: vi.fn(),
      create: vi.fn(),
      createMany: vi.fn(),
    },
    taskStatus: {
      findFirst: vi.fn(
        ({ where }: { where: { id?: number; category?: string } }) =>
          Promise.resolve(
            where.id !== undefined
              ? { id: where.id, category: 'in_progress' }
              : where.category === 'complete'
                ? { id: 13, category: 'complete' }
                : { id: 11, category: 'todo' }
          )
      ),
    },
    user: { findUnique: vi.fn().mockResolvedValue({ timezone: 'UTC' }) },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findPriority.mockResolvedValue({ id: 2 });
    mocks.transaction.mockImplementation(
      async (callback: (client: typeof transaction) => Promise<unknown>) =>
        callback(transaction)
    );
    transaction.task.aggregate.mockResolvedValue({ _max: { position: 4 } });
    transaction.task.create.mockResolvedValue({ id: 8, position: 5 });
    transaction.task.createMany.mockResolvedValue({ count: 0 });
  });

  afterEach(() => vi.useRealTimers());

  it('appends a new task after the active tasks in its project', async () => {
    await expect(
      createTask('user-1', { title: 'New task', projectId: 7 })
    ).resolves.toEqual({ id: 8, position: 5 });

    expect(transaction.task.aggregate).toHaveBeenCalledWith({
      where: {
        userId: 'user-1',
        projectId: 7,
        deletedAt: null,
        archivedAt: null,
      },
      _max: { position: true },
    });
    expect(transaction.task.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          position: 5,
          statusId: 11,
          boardStatus: 'todo',
        }),
      })
    );
  });

  it('creates a task in the selected configured status', async () => {
    await createTask('user-1', {
      title: 'Waiting task',
      projectId: 7,
      statusId: 12,
    });

    expect(transaction.task.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          statusId: 12,
          boardStatus: 'in_progress',
          isDone: false,
        }),
      })
    );
  });

  it('creates completed tasks in the done board status', async () => {
    await createTask('user-1', {
      title: 'Completed task',
      projectId: 7,
      isDone: true,
    });

    expect(transaction.task.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          isDone: true,
          statusId: 13,
          boardStatus: 'done',
        }),
      })
    );
  });

  it('creates only the current task for a recurring series', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-01-30T12:00:00.000Z'));

    await createTask('user-1', {
      title: 'Monthly report',
      projectId: 7,
      scheduledDate: '2026-01-30',
      dueDate: null,
      recurrence: 'monthly',
      recurrenceDays: [15],
      recurrenceInterval: 2,
    });

    expect(transaction.task.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          scheduledDate: new Date('2026-01-30T00:00:00.000Z'),
          dueDate: null,
          recurrence: 'monthly',
          recurrenceDays: [15],
          recurrenceInterval: 2,
          recurrenceAnchorDate: new Date('2026-01-01T00:00:00.000Z'),
        }),
      })
    );
    expect(transaction.task.createMany).not.toHaveBeenCalled();
  });

  it('does not create future daily instances until the current one is completed', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-01-30T12:00:00.000Z'));

    await createTask('user-1', {
      title: 'Daily task',
      projectId: 7,
      scheduledDate: '2026-01-30',
      recurrence: 'daily',
    });

    expect(transaction.task.createMany).not.toHaveBeenCalled();
  });

  it('starts a new project at position one', async () => {
    transaction.task.aggregate.mockResolvedValueOnce({
      _max: { position: null },
    });

    await createTask('user-1', { title: 'First task', projectId: 7 });

    expect(transaction.task.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ position: 1 }),
      })
    );
  });
});
