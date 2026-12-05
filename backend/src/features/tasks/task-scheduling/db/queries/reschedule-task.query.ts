import { prisma } from '../../../../../shared/db/prisma.client';
import type { RescheduleRequest } from '../../utils/reschedule-dates.util';
import { rescheduleDates } from '../../utils/reschedule-dates.util';
import { currentDateInTimeZone } from '../../utils/recurrence-instances.util';

const taskInclude = {
  priorityLevel: true,
  status: true,
  taskLabels: { include: { label: true } },
} as const;

const toDate = (key: string | null) =>
  key ? new Date(`${key}T00:00:00.000Z`) : null;

/**
 * Moves one task (or one occurrence of a repeating task) to a new day. Unlike a schedule edit it
 * leaves the recurrence rule and the rest of the series alone.
 *
 * Returns null when the task is gone, or the reason it can't be moved.
 */
export async function rescheduleTask(
  taskId: number,
  userId: string,
  request: RescheduleRequest
) {
  return prisma.$transaction(async (transaction) => {
    const currentTask = await transaction.task.findFirst({
      where: { id: taskId, userId, deletedAt: null, archivedAt: null },
    });
    if (!currentTask) return null;

    const timeZone =
      (
        await transaction.user.findUnique({
          where: { id: userId },
          select: { timezone: true },
        })
      )?.timezone ?? 'UTC';
    const result = rescheduleDates(
      currentTask,
      request,
      currentDateInTimeZone(timeZone)
    );
    if (!result.ok) return { error: result.reason } as const;

    await transaction.task.update({
      where: { id: taskId },
      data: {
        scheduledDate: toDate(result.scheduledDate),
        dueDate: toDate(result.dueDate),
      },
    });

    const task = await transaction.task.findFirst({
      where: { id: taskId, userId, deletedAt: null },
      include: taskInclude,
    });
    return task ? ({ task } as const) : null;
  });
}

/**
 * Where Postpone would move the task, without moving it: the menu shows this date. Uses the same
 * rule as rescheduleTask, so the label always matches the result.
 */
export async function previewPostponeDate(taskId: number, userId: string) {
  const task = await prisma.task.findFirst({
    where: { id: taskId, userId, deletedAt: null, archivedAt: null },
  });
  if (!task) return null;
  const timeZone =
    (
      await prisma.user.findUnique({
        where: { id: userId },
        select: { timezone: true },
      })
    )?.timezone ?? 'UTC';
  const result = rescheduleDates(
    task,
    { postpone: true },
    currentDateInTimeZone(timeZone)
  );
  return result.ok
    ? ({ date: result.scheduledDate! } as const)
    : ({ error: result.reason } as const);
}
