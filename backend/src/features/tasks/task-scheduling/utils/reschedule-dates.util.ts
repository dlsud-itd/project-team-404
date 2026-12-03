import { getNextOccurrence, type TaskRecurrence } from './next-occurrence.util';

export type RescheduleSource = {
  recurrence: TaskRecurrence | null;
  recurrenceDays: readonly number[];
  recurrenceInterval?: number | null;
  recurrenceAnchorDate?: Date | null;
  recurrenceEndDate: Date | null;
  scheduledDate: Date | null;
};

export type RescheduleRequest = { date: string } | { postpone: true };

export type RescheduleResult =
  | { ok: true; scheduledDate: string | null; dueDate: string | null }
  | { ok: false; reason: 'not-recurring' | 'series-ended' };

const toKey = (date: Date | null) => date?.toISOString().slice(0, 10) ?? null;

/**
 * The new start and end dates for a quick reschedule.
 *
 * - A one-off task's end (due) date moves to the chosen day; its start date is pulled back to
 *   that day when it would otherwise fall after it.
 * - A repeating task has no end date (each occurrence is one day), so the occurrence itself,
 *   its start date, moves.
 * - Postpone moves a repeating task to its first occurrence after both its current date and today.
 */
export function rescheduleDates(
  task: RescheduleSource,
  request: RescheduleRequest,
  today: string
): RescheduleResult {
  const recurrence = task.recurrence ?? 'none';
  const recurring = recurrence !== 'none';
  const scheduled = toKey(task.scheduledDate);

  if ('postpone' in request) {
    if (!recurring) return { ok: false, reason: 'not-recurring' };
    const from = scheduled && scheduled > today ? scheduled : today;
    const next = getNextOccurrence(
      `${from}T00:00:00.000Z`,
      recurrence,
      'UTC',
      task.recurrenceDays,
      task.recurrenceInterval ?? 1,
      task.recurrenceAnchorDate ?? null
    );
    const nextKey = toKey(next)!;
    const endKey = toKey(task.recurrenceEndDate);
    if (endKey && nextKey > endKey)
      return { ok: false, reason: 'series-ended' };
    return { ok: true, scheduledDate: nextKey, dueDate: null };
  }

  if (recurring)
    return { ok: true, scheduledDate: request.date, dueDate: null };
  return {
    ok: true,
    scheduledDate:
      scheduled && scheduled > request.date ? request.date : scheduled,
    dueDate: request.date,
  };
}
