import { randomUUID } from 'node:crypto';
import { prisma } from '../../../../../shared/db/prisma.client';
import type { TaskScheduleUpdateInput } from '../../task-scheduling.types';
import { currentDateInTimeZone } from '../../utils/recurrence-instances.util';
import { toRecurrenceData } from '../../utils/recurrence-data.util';

const taskInclude = {
  priorityLevel: true,
  status: true,
  taskLabels: { include: { label: true } },
} as const;

export async function updateTaskSchedule(
  taskId: number,
  userId: string,
  input: TaskScheduleUpdateInput
) {
  return prisma.$transaction(async (transaction) => {
    const currentTask = await transaction.task.findFirst({
      where: { id: taskId, userId, deletedAt: null, archivedAt: null },
    });
    if (!currentTask) return null;

    const oldRecurrence = currentTask.recurrence ?? 'none';
    const recurrence =
      input.recurrence === undefined
        ? oldRecurrence
        : (input.recurrence ?? 'none');
    const recurrenceDays =
      input.recurrenceDays ??
      (recurrence !== oldRecurrence ? [] : currentTask.recurrenceDays);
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
    const oldEndDate =
      currentTask.recurrenceEndDate?.toISOString().slice(0, 10) ?? null;
    const nextEndDate = recurrenceEndDate?.toISOString().slice(0, 10) ?? null;
    const ruleChanged =
      recurrence !== oldRecurrence ||
      !sameDays(recurrenceDays, currentTask.recurrenceDays) ||
      recurrenceInterval !== (currentTask.recurrenceInterval ?? 1) ||
      nextEndDate !== oldEndDate;
    const scheduledDateChanged =
      input.scheduledDate !== undefined &&
      input.scheduledDate !==
        (currentTask.scheduledDate?.toISOString().slice(0, 10) ?? null);
    const recurring = recurrence !== 'none';
    const timeZone =
      recurring && (ruleChanged || !currentTask.recurrenceAnchorDate)
        ? ((
            await transaction.user.findUnique({
              where: { id: userId },
              select: { timezone: true },
            })
          )?.timezone ?? 'UTC')
        : 'UTC';
    const today = recurring ? currentDateInTimeZone(timeZone) : null;
    const scheduledDate =
      input.scheduledDate !== undefined
        ? input.scheduledDate
        : (currentTask.scheduledDate?.toISOString().slice(0, 10) ?? null);
    const effectiveScheduledDate =
      recurring && !scheduledDate ? today : scheduledDate;
    const newSeriesId =
      recurring && (oldRecurrence === 'none' || ruleChanged)
        ? randomUUID()
        : recurring
          ? currentTask.recurrenceSeriesId
          : null;
    const anchorDate = recurring
      ? ruleChanged ||
        oldRecurrence === 'none' ||
        !currentTask.recurrenceAnchorDate
        ? new Date(`${today!.slice(0, 7)}-01T00:00:00.000Z`)
        : currentTask.recurrenceAnchorDate
      : null;

    if (
      currentTask.recurrenceSeriesId &&
      oldRecurrence !== 'none' &&
      (ruleChanged || scheduledDateChanged || !recurring)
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

    await transaction.task.update({
      where: { id: taskId },
      data: {
        ...(input.scheduledDate !== undefined || (recurring && !scheduledDate)
          ? {
              scheduledDate: effectiveScheduledDate
                ? new Date(`${effectiveScheduledDate}T00:00:00.000Z`)
                : null,
            }
          : {}),
        ...(input.dueDate !== undefined
          ? {
              dueDate: recurring
                ? null
                : input.dueDate
                  ? new Date(`${input.dueDate}T00:00:00.000Z`)
                  : null,
            }
          : recurring
            ? { dueDate: null }
            : {}),
        ...toRecurrenceData({
          ...(input.recurrence === undefined ? {} : { recurrence }),
          ...(input.recurrenceDays !== undefined || recurrence !== oldRecurrence
            ? { recurrenceDays }
            : {}),
          ...(input.recurrenceInterval !== undefined ||
          recurrence !== oldRecurrence ||
          ruleChanged
            ? { recurrenceInterval }
            : {}),
          ...(input.recurrenceEndDate !== undefined ||
          recurrence !== oldRecurrence
            ? {
                recurrenceEndDate:
                  input.recurrenceEndDate === undefined
                    ? null
                    : input.recurrenceEndDate,
              }
            : {}),
          ...(recurring ? { recurrenceAnchorDate: anchorDate } : {}),
          ...(input.recurrence !== undefined && recurrence === 'none'
            ? { recurrenceAnchorDate: null }
            : {}),
        }),
        ...(recurrence !== oldRecurrence ||
        (ruleChanged && recurring) ||
        oldRecurrence === 'none'
          ? { recurrenceSeriesId: newSeriesId }
          : {}),
      },
    });

    return transaction.task.findFirst({
      where: { id: taskId, userId, deletedAt: null },
      include: taskInclude,
    });
  });
}

function sameDays(left: readonly number[], right: readonly number[]): boolean {
  return (
    left.length === right.length &&
    left.every((day, index) => day === right[index])
  );
}
