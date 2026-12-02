import {
  getNextOccurrence,
  type TaskRecurrence,
} from '../../task-scheduling/utils/next-occurrence.util';

export type OccurrenceSource = {
  scheduledDate: Date | null;
  dueDate: Date | null;
  recurrence?: TaskRecurrence | null;
  /** Weekdays (0–6) for weekly repeats; 1, 15, or 32 (last day) for monthly repeats. */
  recurrenceDays?: number[] | null;
  recurrenceInterval?: number | null;
  recurrenceAnchorDate?: Date | null;
  recurrenceEndDate?: Date | null;
};

/** Daily repeats over a little more than a year; stops a bad rule from looping forever. */
const MAX_STEPS = 400;

export function isRepeating(task: OccurrenceSource): boolean {
  return !!task.recurrence && task.recurrence !== 'none';
}

/** The date a repeating task is next due: its due date, or its start date when it has none. */
export function nextOccurrence(task: OccurrenceSource): string | null {
  if (!isRepeating(task)) return null;
  const current = task.dueDate ?? task.scheduledDate;
  return current ? dateOnly(current) : null;
}

/**
 * The task's next date and every later repeat that falls inside [from, to], as YYYY-MM-DD.
 * Uses the same rule that moves a repeating task on when it is completed, so the timeline
 * shows exactly the days the task will land on. Empty for one-off tasks.
 */
export function listOccurrences(
  task: OccurrenceSource,
  from: string,
  to: string
): string[] {
  const first = task.dueDate ?? task.scheduledDate;
  if (!first || !task.recurrence || task.recurrence === 'none') return [];

  const end = task.recurrenceEndDate ? dateOnly(task.recurrenceEndDate) : null;
  const days = task.recurrence === 'daily' ? [] : (task.recurrenceDays ?? []);
  const dates: string[] = [];
  let current = new Date(first);

  for (let step = 0; step < MAX_STEPS; step++) {
    const day = dateOnly(current);
    if (day > to || (end !== null && day > end)) break;
    if (day >= from) dates.push(day);
    current = getNextOccurrence(
      current,
      task.recurrence,
      'UTC',
      days,
      task.recurrenceInterval ?? 1,
      task.recurrenceAnchorDate
    );
  }
  return dates;
}

function dateOnly(value: Date) {
  return value.toISOString().slice(0, 10);
}
