import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
}));

vi.mock('../../../../../shared/db/prisma.client', () => ({
  prisma: { $transaction: mocks.transaction },
}));

import { TaskNotDueYetError } from '../../../shared/errors/task-not-due-yet.error';
import { updateTask } from './update-task.query';

describe('updateTask', () => {
  const currentTask = {
    id: 1,
    userId: 'user-1',
    projectId: 3,
    isDone: false,
    statusId: 11,
    status: { id: 11, category: 'todo' as const },
    archivedAt: null,
    taskLabels: [],
  };
  const transaction = {
    task: {
      findFirst: vi.fn(),
      aggregate: vi.fn(),
      updateMany: vi.fn(),
      update: vi.fn(),
      create: vi.fn(),
      createMany: vi.fn(),
    },
    taskCompletionEvent: { upsert: vi.fn() },
    taskStatus: {
      findFirst: vi.fn(
        ({ where }: { where: { id?: number; category?: string } }) =>
          Promise.resolve(
            where.id !== undefined
              ? { id: where.id, category: 'in_progress' }
              : where.category === 'complete'
                ? { id: 13, category: 'complete' }
                : where.category === 'in_progress'
                  ? { id: 12, category: 'in_progress' }
                  : { id: 11, category: 'todo' }
          )
      ),
    },
    priorityLevel: { findFirst: vi.fn() },
    user: { findUnique: vi.fn().mockResolvedValue({ timezone: 'UTC' }) },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.transaction.mockImplementation(
      async (callback: (client: typeof transaction) => Promise<unknown>) =>
        callback(transaction)
    );
    transaction.task.findFirst
      .mockResolvedValueOnce(currentTask)
      .mockResolvedValueOnce({ ...currentTask, projectId: 7, position: 5 });
    transaction.task.aggregate.mockResolvedValue({ _max: { position: 4 } });
    transaction.task.updateMany.mockResolvedValue({ count: 1 });
    transaction.task.createMany.mockResolvedValue({ count: 0 });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('appends a task to the destination project when moved', async () => {
    await updateTask(1, 'user-1', { projectId: 7 });

    expect(transaction.task.aggregate).toHaveBeenCalledWith({
      where: {
        userId: 'user-1',
        projectId: 7,
        deletedAt: null,
        archivedAt: null,
        isDone: false,
      },
      _max: { position: true },
    });
    expect(transaction.task.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ projectId: 7, position: 5 }),
      })
    );
  });

  it('updates board status together with completion state', async () => {
    await updateTask(1, 'user-1', { isDone: true });

    expect(transaction.task.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          isDone: true,
          statusId: 13,
          boardStatus: 'done',
        }),
      })
    );
  });

  it('keeps an in-progress status when completion remains false', async () => {
    transaction.task.findFirst
      .mockReset()
      .mockResolvedValueOnce({
        ...currentTask,
        boardStatus: 'in_progress',
        statusId: 12,
        status: { id: 12, category: 'in_progress' },
      })
      .mockResolvedValueOnce({
        ...currentTask,
        boardStatus: 'in_progress',
        statusId: 12,
        status: { id: 12, category: 'in_progress' },
      });

    await updateTask(1, 'user-1', { isDone: false });

    expect(transaction.task.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          isDone: false,
          boardStatus: 'in_progress',
        }),
      })
    );
  });

  it('enables a recurrence without creating future instances', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-01-30T12:00:00.000Z'));
    const task = {
      ...currentTask,
      recurrence: 'none' as const,
      recurrenceDays: [],
      recurrenceEndDate: null,
      recurrenceSeriesId: null,
      scheduledDate: null,
      dueDate: null,
      title: 'Daily task',
      description: null,
      priorityId: 2,
    };
    const updatedTask = {
      ...task,
      recurrence: 'daily' as const,
      scheduledDate: new Date('2026-01-30T00:00:00.000Z'),
      recurrenceSeriesId: '4aeea011-7de8-477f-91e8-c3935c31df2e',
    };
    transaction.task.findFirst
      .mockReset()
      .mockResolvedValueOnce(task)
      .mockResolvedValueOnce(updatedTask);

    await updateTask(1, 'user-1', {
      recurrence: 'daily',
      scheduledDate: '2026-01-30',
    });

    expect(transaction.task.createMany).not.toHaveBeenCalled();
    expect(transaction.task.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          recurrence: 'daily',
          scheduledDate: new Date('2026-01-30T00:00:00.000Z'),
          dueDate: null,
          recurrenceSeriesId: expect.any(String),
        }),
      })
    );
  });

  it('records and generates a recurring completion only once', async () => {
    const recurringTask = {
      ...currentTask,
      recurrence: 'daily' as const,
      recurrenceDays: [],
      recurrenceEndDate: null,
      recurrenceSeriesId: null,
      title: 'Daily task',
      description: null,
      priorityId: 2,
      dueDate: null,
      scheduledDate: new Date('2026-11-18T00:00:00.000Z'),
    };
    const completedTask = {
      ...recurringTask,
      isDone: true,
      boardStatus: 'done' as const,
      doneAt: new Date('2026-11-19T00:00:00.000Z'),
    };
    transaction.task.findFirst
      .mockReset()
      .mockResolvedValueOnce(recurringTask)
      .mockResolvedValueOnce(completedTask)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(completedTask)
      .mockResolvedValueOnce(completedTask);

    await updateTask(1, 'user-1', { isDone: true });
    await updateTask(1, 'user-1', { isDone: true });

    expect(transaction.taskCompletionEvent.upsert).toHaveBeenCalledTimes(1);
    expect(transaction.task.create).toHaveBeenCalledTimes(1);
    expect(transaction.task.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          isDone: false,
          recurrence: 'daily',
          recurrenceSeriesId: expect.any(String),
          scheduledDate: new Date('2026-11-19T00:00:00.000Z'),
          dueDate: null,
        }),
      })
    );
  });

  it('uses the browser completion date for due checks in development', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T12:00:00.000Z'));

    const recurringTask = {
      ...currentTask,
      recurrence: 'monthly' as const,
      recurrenceDays: [4],
      recurrenceInterval: 1,
      recurrenceEndDate: null,
      recurrenceSeriesId: 'series-1',
      recurrenceAnchorDate: new Date('2026-12-01T00:00:00.000Z'),
      dueDate: null,
      scheduledDate: new Date('2027-01-04T00:00:00.000Z'),
      title: 'Monthly task',
      description: null,
      priorityId: 2,
    };
    const completedTask = {
      ...recurringTask,
      isDone: true,
      doneAt: new Date('2027-01-04T12:00:00.000Z'),
    };
    transaction.task.findFirst
      .mockReset()
      .mockResolvedValueOnce(recurringTask)
      .mockResolvedValueOnce(completedTask)
      .mockResolvedValueOnce(null);

    await updateTask(1, 'user-1', {
      isDone: true,
      doneAt: '2027-01-04T12:00:00.000Z',
    });

    expect(transaction.task.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          doneAt: new Date('2027-01-04T12:00:00.000Z'),
        }),
      })
    );
    expect(transaction.taskCompletionEvent.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          taskId_completedOn: {
            taskId: 1,
            completedOn: new Date('2027-01-04T00:00:00.000Z'),
          },
        },
      })
    );
  });

  it('ignores a future browser completion date outside development', async () => {
    vi.stubEnv('NODE_ENV', 'test');
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T12:00:00.000Z'));

    const recurringTask = {
      ...currentTask,
      recurrence: 'monthly' as const,
      recurrenceDays: [4],
      recurrenceInterval: 1,
      recurrenceEndDate: null,
      recurrenceSeriesId: 'series-1',
      recurrenceAnchorDate: new Date('2026-12-01T00:00:00.000Z'),
      dueDate: null,
      scheduledDate: new Date('2027-01-04T00:00:00.000Z'),
    };
    transaction.task.findFirst.mockReset().mockResolvedValueOnce(recurringTask);

    await expect(
      updateTask(1, 'user-1', {
        isDone: true,
        doneAt: '2027-01-04T12:00:00.000Z',
      })
    ).rejects.toBeInstanceOf(TaskNotDueYetError);
    expect(transaction.task.updateMany).not.toHaveBeenCalled();
  });

  it('does not duplicate a pre-created next occurrence when completing a task', async () => {
    const recurringTask = {
      ...currentTask,
      recurrence: 'daily' as const,
      recurrenceDays: [],
      recurrenceEndDate: null,
      recurrenceSeriesId: '4aeea011-7de8-477f-91e8-c3935c31df2e',
      title: 'Daily task',
      description: null,
      priorityId: 2,
      dueDate: null,
      scheduledDate: new Date('2026-11-18T00:00:00.000Z'),
    };
    const completedTask = {
      ...recurringTask,
      isDone: true,
      doneAt: new Date(),
    };
    transaction.task.findFirst
      .mockReset()
      .mockResolvedValueOnce(recurringTask)
      .mockResolvedValueOnce(completedTask)
      .mockResolvedValueOnce({ id: 2 });

    await updateTask(1, 'user-1', { isDone: true });

    expect(transaction.task.findFirst).toHaveBeenLastCalledWith({
      where: {
        recurrenceSeriesId: recurringTask.recurrenceSeriesId,
        scheduledDate: new Date('2026-11-19T00:00:00.000Z'),
        deletedAt: null,
      },
      select: { id: true },
    });
    expect(transaction.task.create).not.toHaveBeenCalled();
  });
});
