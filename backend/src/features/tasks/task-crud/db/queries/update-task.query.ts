import type { Prisma } from '@prisma/client';
import { env } from '../../../../../config/env';
import { prisma } from '../../../../../shared/db/prisma.client';
import type { UpdateTaskInput } from '../../types/task-crud.types';
import { toRecurrenceData } from '../../../task-scheduling/utils/recurrence-data.util';
import { RecurrenceService } from '../../../task-scheduling/services/recurrence.service';
import { InvalidTaskPriorityError } from '../../errors/invalid-task-priority.error';
import { InvalidTaskStatusError } from '../../errors/invalid-task-status.error';
import { TaskArchivedError } from '../../../shared/errors/task-archived.error';
import { TaskNotDueYetError } from '../../../shared/errors/task-not-due-yet.error';
import { getNextTaskPosition } from './get-next-task-position.query';
import { randomUUID } from 'node:crypto';
import { currentDateInTimeZone } from '../../../task-scheduling/utils/recurrence-instances.util';

const recurrenceService = new RecurrenceService();
const taskInclude = {
  priorityLevel: true,
  status: true,
  taskLabels: { include: { label: true } },
} as const;

export async function updateTask(
  taskId: number,
  userId: string,
  input: UpdateTaskInput,
  transaction?: Prisma.TransactionClient
) {
  if (transaction) {
    return updateTaskInTransaction(transaction, taskId, userId, input);
  }
  return prisma.$transaction((client) =>
    updateTaskInTransaction(client, taskId, userId, input)
  );
}

async function updateTaskInTransaction(
  transaction: Prisma.TransactionClient,
  taskId: number,
  userId: string,
  input: UpdateTaskInput
) {
  const currentTask = await transaction.task.findFirst({
    where: { id: taskId, userId, deletedAt: null },
    include: taskInclude,
  });
  if (!currentTask) return null;
  if (currentTask.archivedAt !== null) {
    throw new TaskArchivedError();
  }

  const changesStatus =
    input.statusId !== undefined || input.isDone !== undefined;
  const targetStatus = changesStatus
    ? await resolveTaskStatus(transaction, userId, currentTask, input)
    : currentTask.status;
  const targetIsDone = changesStatus
    ? targetStatus?.category === 'complete'
    : currentTask.isDone;
  const completing = targetIsDone && !currentTask.isDone;
  const uncompleting = !targetIsDone && currentTask.isDone;
  // Browser time-travel tools affect this timestamp locally, but do not change Node's clock.
  const completedAt = completing
    ? (process.env.NODE_ENV ?? env.NODE_ENV) === 'development' && input.doneAt
      ? new Date(input.doneAt)
      : new Date()
    : null;
  const oldRecurrence = currentTask.recurrence ?? 'none';
  const recurrence = input.recurrence ?? oldRecurrence;
  const recurrenceDays =
    input.recurrenceDays ??
    (recurrence !== oldRecurrence ? [] : (currentTask.recurrenceDays ?? []));
  const recurrenceInterval =
    recurrence === 'monthly'
      ? (input.recurrenceInterval ??
        (recurrence !== oldRecurrence
          ? 1
          : (currentTask.recurrenceInterval ?? 1)))
      : 1;
  const recurrenceEndDate =
    input.recurrenceEndDate === undefined
      ? recurrence === 'none'
        ? null
        : currentTask.recurrenceEndDate
      : input.recurrenceEndDate
        ? new Date(`${input.recurrenceEndDate}T00:00:00.000Z`)
        : null;
  const recurrenceRuleChanged =
    recurrence !== oldRecurrence ||
    !sameDays(recurrenceDays, currentTask.recurrenceDays ?? []) ||
    recurrenceInterval !== (currentTask.recurrenceInterval ?? 1) ||
    (recurrenceEndDate?.toISOString().slice(0, 10) ?? null) !==
      (currentTask.recurrenceEndDate?.toISOString().slice(0, 10) ?? null);
  const startsRecurring = oldRecurrence === 'none' && recurrence !== 'none';
  const recurring = recurrence !== 'none';
  const recurrenceOwner =
    recurring &&
    (startsRecurring ||
      recurrenceRuleChanged ||
      !currentTask.recurrenceAnchorDate)
      ? await transaction.user.findUnique({
          where: { id: userId },
          select: { timezone: true },
        })
      : null;
  const recurrenceTimeZone = recurrenceOwner?.timezone ?? 'UTC';
  const recurrenceToday =
    recurring && recurrenceOwner
      ? currentDateInTimeZone(recurrenceTimeZone)
      : null;
  const recurrenceStartDate = startsRecurring
    ? input.scheduledDate ||
      (currentTask.scheduledDate
        ? dateKey(currentTask.scheduledDate)
        : currentTask.dueDate
          ? dateKey(currentTask.dueDate)
          : recurrenceToday)
    : null;
  const recurrenceSeriesId = !recurring
    ? null
    : startsRecurring || (recurrenceRuleChanged && oldRecurrence !== 'none')
      ? randomUUID()
      : currentTask.recurrenceSeriesId;
  const scheduledDateChanged =
    input.scheduledDate !== undefined &&
    input.scheduledDate !==
      (currentTask.scheduledDate?.toISOString().slice(0, 10) ?? null);
  if (
    currentTask.recurrenceSeriesId &&
    oldRecurrence !== 'none' &&
    (recurrenceRuleChanged || scheduledDateChanged || !recurring)
  ) {
    await transaction.task.updateMany({
      where: {
        recurrenceSeriesId: currentTask.recurrenceSeriesId,
        id: { not: taskId },
        deletedAt: null,
      },
      data: { deletedAt: new Date() },
    });
  }
  const recurrenceAnchorDate = recurring
    ? recurrenceRuleChanged ||
      startsRecurring ||
      !currentTask.recurrenceAnchorDate
      ? new Date(`${recurrenceToday!.slice(0, 7)}-01T00:00:00.000Z`)
      : currentTask.recurrenceAnchorDate
    : null;
  if (completing) {
    await assertOccurrenceIsDue(
      transaction,
      userId,
      currentTask,
      completedAt ?? new Date()
    );
  }
  const targetProjectId = input.projectId ?? currentTask.projectId;
  let position: number | undefined;
  if (completing) {
    position = await getNextTaskPosition(
      transaction,
      userId,
      targetProjectId,
      true
    );
  } else if (uncompleting) {
    position = await getNextTaskPosition(
      transaction,
      userId,
      targetProjectId,
      false
    );
  } else if (targetProjectId !== currentTask.projectId) {
    position = await getNextTaskPosition(
      transaction,
      userId,
      targetProjectId,
      currentTask.isDone
    );
  }
  const priorityLevel =
    input.priorityId !== undefined
      ? await transaction.priorityLevel.findFirst({
          where: { id: input.priorityId, userId, deletedAt: null },
          select: { id: true },
        })
      : input.priority !== undefined
        ? await transaction.priorityLevel.findFirst({
            where: {
              userId,
              deletedAt: null,
              name: { equals: input.priority, mode: 'insensitive' },
            },
            select: { id: true },
          })
        : null;
  if (
    (input.priority !== undefined || input.priorityId !== undefined) &&
    !priorityLevel
  ) {
    throw new InvalidTaskPriorityError();
  }

  const result = await transaction.task.updateMany({
    where: {
      id: taskId,
      userId,
      deletedAt: null,
      archivedAt: null,
      ...(completing ? { isDone: false } : {}),
    },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined
        ? { description: input.description }
        : {}),
      ...(input.projectId !== undefined ? { projectId: input.projectId } : {}),
      ...(position !== undefined ? { position } : {}),
      ...(input.scheduledDate !== undefined
        ? {
            scheduledDate: input.scheduledDate
              ? new Date(`${input.scheduledDate}T00:00:00.000Z`)
              : null,
          }
        : {}),
      ...(startsRecurring && recurrenceStartDate
        ? { scheduledDate: new Date(`${recurrenceStartDate}T00:00:00.000Z`) }
        : {}),
      ...(input.dueDate !== undefined && !recurring
        ? {
            dueDate: input.dueDate
              ? new Date(`${input.dueDate}T00:00:00.000Z`)
              : null,
          }
        : {}),
      ...(recurring ? { dueDate: null } : {}),
      ...(recurrenceRuleChanged || startsRecurring || !recurring
        ? {
            recurrenceSeriesId,
            recurrenceAnchorDate,
          }
        : {}),
      ...toRecurrenceData({
        ...input,
        ...(input.recurrence !== undefined
          ? {
              recurrenceDays,
              recurrenceInterval,
              recurrenceAnchorDate,
              recurrenceEndDate:
                input.recurrenceEndDate === undefined
                  ? currentTask.recurrenceEndDate
                    ? dateKey(currentTask.recurrenceEndDate)
                    : null
                  : input.recurrenceEndDate,
            }
          : {}),
      }),
      ...(input.priority !== undefined || input.priorityId !== undefined
        ? { priorityId: priorityLevel!.id }
        : {}),
      ...(changesStatus && targetStatus
        ? {
            statusId: targetStatus.id,
            boardStatus: boardStatusForCategory(targetStatus.category),
          }
        : {}),
      ...(changesStatus
        ? {
            isDone: targetIsDone,
          }
        : {}),
      ...(completing
        ? { doneAt: completedAt }
        : uncompleting
          ? { doneAt: null }
          : input.doneAt !== undefined
            ? { doneAt: input.doneAt ? new Date(input.doneAt) : null }
            : {}),
    },
  });

  const updatedTask = await transaction.task.findFirst({
    where: { id: taskId, userId, deletedAt: null },
    include: taskInclude,
  });
  if (!updatedTask) return null;
  if (updatedTask.archivedAt !== null) {
    throw new TaskArchivedError();
  }
  if (result.count === 0 && !updatedTask.isDone) return null;

  if (completing && result.count > 0) {
    const owner = await transaction.user.findUnique({
      where: { id: userId },
      select: { timezone: true },
    });
    const timezone = owner?.timezone ?? 'UTC';
    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(completedAt ?? new Date());
    const seriesId =
      updatedTask.recurrenceSeriesId ??
      (updatedTask.recurrence && updatedTask.recurrence !== 'none'
        ? randomUUID()
        : null);
    if (seriesId && !updatedTask.recurrenceSeriesId) {
      await transaction.task.update({
        where: { id: updatedTask.id },
        data: { recurrenceSeriesId: seriesId },
      });
    }
    await transaction.taskCompletionEvent.upsert({
      where: {
        taskId_completedOn: {
          taskId: updatedTask.id,
          completedOn: new Date(`${today}T00:00:00.000Z`),
        },
      },
      create: {
        taskId: updatedTask.id,
        userId,
        seriesId,
        completedOn: new Date(`${today}T00:00:00.000Z`),
      },
      update: {},
    });
    const next = recurrenceService.createNextOccurrence(updatedTask, timezone);
    if (next) {
      const nextDate = new Date(`${next.scheduledDate}T00:00:00.000Z`);
      const existingNext = await transaction.task.findFirst({
        where: {
          recurrenceSeriesId: seriesId,
          scheduledDate: nextDate,
          deletedAt: null,
        },
        select: { id: true },
      });
      if (!existingNext) {
        const defaultStatus = await transaction.taskStatus.findFirst({
          where: {
            userId: updatedTask.userId,
            category: 'todo',
            isDefault: true,
            archivedAt: null,
          },
          select: { id: true },
        });
        if (!defaultStatus) throw new InvalidTaskStatusError();
        await transaction.task.create({
          data: {
            userId: updatedTask.userId,
            projectId: updatedTask.projectId,
            statusId: defaultStatus.id,
            boardStatus: 'todo',
            position: await getNextTaskPosition(
              transaction,
              updatedTask.userId,
              updatedTask.projectId,
              false
            ),
            title: updatedTask.title,
            description: updatedTask.description,
            priorityId: updatedTask.priorityId,
            scheduledDate: nextDate,
            dueDate: null,
            recurrence: updatedTask.recurrence ?? 'none',
            recurrenceDays: updatedTask.recurrenceDays ?? [],
            recurrenceInterval: updatedTask.recurrenceInterval ?? 1,
            recurrenceAnchorDate: updatedTask.recurrenceAnchorDate,
            recurrenceEndDate: updatedTask.recurrenceEndDate,
            recurrenceSeriesId: seriesId,
            isDone: false,
            doneAt: null,
            taskLabels: {
              create: updatedTask.taskLabels.map(({ labelId }) => ({
                labelId,
              })),
            },
          },
        });
      }
    }
  }

  return updatedTask;
}

async function resolveTaskStatus(
  transaction: Prisma.TransactionClient,
  userId: string,
  currentTask: {
    isDone: boolean;
    status?: {
      id: number;
      category: 'todo' | 'in_progress' | 'complete';
    } | null;
  },
  input: UpdateTaskInput
) {
  if (input.statusId !== undefined && input.statusId !== null) {
    const status = await transaction.taskStatus.findFirst({
      where: { id: input.statusId, userId, archivedAt: null },
      select: { id: true, category: true },
    });
    if (!status) throw new InvalidTaskStatusError();
    return status;
  }

  if (input.isDone === currentTask.isDone && currentTask.status)
    return currentTask.status;
  const category = input.isDone
    ? 'complete'
    : currentTask.status?.category === 'complete'
      ? 'todo'
      : (currentTask.status?.category ?? 'todo');
  const status = await transaction.taskStatus.findFirst({
    where: { userId, category, isDefault: true, archivedAt: null },
    select: { id: true, category: true },
  });
  if (!status) throw new InvalidTaskStatusError();
  return status;
}

function boardStatusForCategory(category: 'todo' | 'in_progress' | 'complete') {
  return category === 'complete' ? 'done' : category;
}

function sameDays(left: readonly number[], right: readonly number[]): boolean {
  return (
    left.length === right.length &&
    left.every((day, index) => day === right[index])
  );
}

function dateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * A repeating task's occurrence can only be completed on or after its own day, so ticking ahead
 * can't run the series into the future while the streak stays put.
 */
async function assertOccurrenceIsDue(
  transaction: Prisma.TransactionClient,
  userId: string,
  task: {
    recurrence: string | null;
    dueDate: Date | null;
    scheduledDate: Date | null;
  },
  completedAt: Date
) {
  if (!task.recurrence || task.recurrence === 'none') return;
  const occurrence = task.dueDate ?? task.scheduledDate;
  if (!occurrence) return;
  const owner = await transaction.user.findUnique({
    where: { id: userId },
    select: { timezone: true },
  });
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: owner?.timezone ?? 'UTC',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(completedAt);
  const occurrenceDay = occurrence.toISOString().slice(0, 10);
  if (occurrenceDay > today) throw new TaskNotDueYetError(occurrenceDay);
}
