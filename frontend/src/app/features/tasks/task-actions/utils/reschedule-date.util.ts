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
