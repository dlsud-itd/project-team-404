import type { TaskRecurrence } from '../../task-scheduling/types/task-scheduling.types';
import type { RescheduleChoice } from '../task-actions.types';

/** Adds whole days to a YYYY-MM-DD calendar date. */
export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + days));
  return next.toISOString().slice(0, 10);
}

/** The day a quick reschedule moves a task to; postponing is worked out by the server. */
export function rescheduleTarget(
  choice: Exclude<RescheduleChoice, 'postpone'>,
  today: string,
): string {
  switch (choice) {
    case 'today':
      return today;
    case 'tomorrow':
      return addDays(today, 1);
    case 'next-week':
      // The same weekday next week.
      return addDays(today, 7);
  }
}

/** A short day label such as "Thu, Dec 10". */
export function shortDayLabel(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

/** A month and day such as "Jan 15". */
export function monthDayLabel(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

/**
 * How Postpone's date is written, by how the task repeats: a daily task's next repeat is usually
 * "Tomorrow", a weekly one's names the day ("Mon, Dec 7"), a monthly one's the date ("Jan 15").
 */
export function postponeLabel(date: string, recurrence: TaskRecurrence, today: string): string {
  switch (recurrence) {
    case 'daily':
      return date === addDays(today, 1) ? 'Tomorrow' : shortDayLabel(date);
    case 'monthly':
      return monthDayLabel(date);
    default:
      return shortDayLabel(date);
  }
}
