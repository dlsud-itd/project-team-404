import { formatDate } from './date-format.util';

export type TaskDateTone = 'today' | 'tomorrow' | 'weekday' | 'secondary';

export interface TaskDateLabel {
  label: string;
  tone: TaskDateTone;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Labels a task date relative to today, using this Monday-to-Sunday calendar week. */
export function taskDateLabel(date: string, today: string): TaskDateLabel {
  const dateDay = dayNumber(date);
  const todayDay = dayNumber(today);
  if (dateDay === todayDay) return { label: 'Today', tone: 'today' };
  if (dateDay === todayDay + 1) return { label: 'Tomorrow', tone: 'tomorrow' };

  const weekday = new Date(todayDay * DAY_MS).getUTCDay();
  const weekStart = todayDay - ((weekday + 6) % 7);
  if (dateDay >= weekStart && dateDay <= weekStart + 6) {
    const [year, month, day] = date.split('-').map(Number);
    const label = new Date(Date.UTC(year, month - 1, day)).toLocaleDateString('en-US', {
      weekday: 'long',
      timeZone: 'UTC',
    });
    return { label, tone: 'weekday' };
  }

  const [year, month, day] = today.split('-').map(Number);
  return { label: formatDate(date, new Date(year, month - 1, day)), tone: 'secondary' };
}

function dayNumber(date: string): number {
  const [year, month, day] = date.split('-').map(Number);
  return Date.UTC(year, month - 1, day) / DAY_MS;
}
