import { WEEKDAYS, type TaskRecurrence, type Weekday } from '../types/task-scheduling.types';
import { formatDate } from './date-format.util';

const UNITS: Record<Exclude<TaskRecurrence, 'none'>, string> = {
  daily: 'day',
  weekly: 'week',
  monthly: 'month',
};

/** "Every week" or "Every 2 weeks"; null for a task that does not repeat. */
export function recurrenceLabel(recurrence: TaskRecurrence, interval = 1): string | null {
  if (recurrence === 'none') return null;
  const unit = UNITS[recurrence];
  if (recurrence === 'monthly' && interval === 2) return 'Every other month';
  return interval === 1 ? `Every ${unit}` : `Every ${interval} ${unit}s`;
}

/** [1, 3, 5] → "Mon, Wed and Fri", Sunday first. */
export function weekdayList(days: readonly Weekday[]): string {
  const names = WEEKDAYS.filter((d) => days.includes(d.value)).map((d) => d.short);
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names.join('');
}

/**
 * The whole rule in words: "Every week on Mon and Thu" or "Every month on the 2nd". Null for a
 * task that does not repeat.
 */
export function recurrenceSummary(
  recurrence: TaskRecurrence,
  days: readonly number[] = [],
  endDate: string | null = null,
  today?: Date,
  interval = 1,
): string | null {
  const label = recurrenceLabel(recurrence, recurrence === 'monthly' ? interval : 1);
  if (!label) return null;
  const on =
    recurrence === 'weekly' && days.length
      ? ` on ${weekdayList(days.filter(isWeekday))}`
      : recurrence === 'monthly' && days.length
        ? ` on ${days.map(ordinal).join(' and ')}`
        : '';
  const until = endDate ? `, until ${formatDate(endDate, today)}` : '';
  return `${label}${on}${until}`;
}

function isWeekday(day: number): day is Weekday {
  return Number.isInteger(day) && day >= 0 && day <= 6;
}

function ordinal(day: number): string {
  if (day === 32) return 'the last day of the month';
  const suffix =
    day % 100 >= 11 && day % 100 <= 13
      ? 'th'
      : (({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[day % 10] ?? 'th');
  return `the ${day}${suffix} day of the month`;
}
