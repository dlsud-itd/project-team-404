import { prisma } from '../../../../../shared/db/prisma.client';
import type { CreateTaskInput } from '../../types/task-crud.types';
import { toRecurrenceData } from '../../../task-scheduling/utils/recurrence-data.util';
import { InvalidTaskPriorityError } from '../../errors/invalid-task-priority.error';
import { InvalidTaskStatusError } from '../../errors/invalid-task-status.error';
import { getNextTaskPosition } from './get-next-task-position.query';
import { randomUUID } from 'node:crypto';
import { currentDateInTimeZone } from '../../../task-scheduling/utils/recurrence-instances.util';

export async function createTask(userId: string, input: CreateTaskInput) {
  const priorityLevel = await resolveUserPriorityLevel(userId, input);
  if (!priorityLevel) {
    if (input.priority !== undefined || input.priorityId !== undefined) {
      throw new InvalidTaskPriorityError();
    }
    throw new Error('Default priority is not configured for this user');
  }

  return prisma.$transaction(async (transaction) => {
    const status = input.statusId
      ? await transaction.taskStatus.findFirst({
          where: {
            id: input.statusId,
            userId,
            archivedAt: null,
          },
        })
      : await transaction.taskStatus.findFirst({
          where: {
            userId,
            category: input.isDone ? 'complete' : 'todo',
            isDefault: true,
            archivedAt: null,
          },
        });
    if (!status) throw new InvalidTaskStatusError();
    const position = await getNextTaskPosition(
      transaction,
      userId,
      input.projectId ?? null
    );
    const recurrence = input.recurrence ?? 'none';
    const recurring = recurrence !== 'none';
    const owner = recurring
      ? await transaction.user.findUnique({
          where: { id: userId },
          select: { timezone: true },
        })
      : null;
    const timeZone = owner?.timezone ?? 'UTC';
    const today = recurring ? currentDateInTimeZone(timeZone) : null;
    const scheduledDate = recurring
      ? (input.scheduledDate ?? input.dueDate ?? today)
      : input.scheduledDate;
    const recurrenceDays = input.recurrenceDays ?? [];
    const recurrenceInterval = input.recurrenceInterval ?? 1;
    const seriesId = recurring ? randomUUID() : null;

    const task = await transaction.task.create({
      data: {
        userId,
        title: input.title,
        description: input.description ?? null,
        projectId: input.projectId ?? null,
        statusId: status.id,
        position,
        priorityId: priorityLevel.id,
        scheduledDate: scheduledDate
          ? new Date(`${scheduledDate}T00:00:00.000Z`)
          : null,
        dueDate:
          !recurring && input.dueDate
            ? new Date(`${input.dueDate}T00:00:00.000Z`)
            : null,
        ...toRecurrenceData({
          recurrence,
          recurrenceDays,
          recurrenceInterval,
          recurrenceEndDate: input.recurrenceEndDate,
          recurrenceAnchorDate: today
            ? new Date(`${today.slice(0, 7)}-01T00:00:00.000Z`)
            : null,
        }),
        isDone: status.category === 'complete',
        boardStatus: boardStatusForCategory(status.category),
        doneAt: input.doneAt ? new Date(input.doneAt) : null,
        recurrenceSeriesId: seriesId,
      },
      include: {
        priorityLevel: true,
        status: true,
        taskLabels: { include: { label: true } },
      },
    });

    return task;
  });
}

function boardStatusForCategory(category: 'todo' | 'in_progress' | 'complete') {
  return category === 'complete' ? 'done' : category;
}

async function resolveUserPriorityLevel(
  userId: string,
  input: CreateTaskInput
) {
  if (input.priorityId !== undefined) {
    return prisma.priorityLevel.findFirst({
      where: { id: input.priorityId, userId, deletedAt: null },
      select: { id: true },
    });
  }

  if (input.priority !== undefined) {
    return prisma.priorityLevel.findFirst({
      where: {
        userId,
        deletedAt: null,
        name: { equals: input.priority, mode: 'insensitive' },
      },
      select: { id: true },
    });
  }

  return prisma.priorityLevel.findFirst({
    where: { userId, deletedAt: null, isDefault: true },
    select: { id: true },
  });
}
