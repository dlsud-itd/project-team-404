import { getNextOccurrence } from '../task-scheduling/utils/next-occurrence.util';

export interface StreakPauseCalendar {
  daysOff: readonly number[];
  vacationPeriods: readonly {
    startedOn: string;
    endedOn: string | null;
  }[];
}

export interface StreakRule {
  recurrence: 'daily' | 'weekly' | 'monthly';
  recurrenceDays?: readonly number[];
  recurrenceInterval?: number;
  recurrenceAnchorDate?: Date | string | null;
}

const NO_PAUSES: StreakPauseCalendar = { daysOff: [], vacationPeriods: [] };

export function localDateString(timezone: string, date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function addDays(date: string, days: number) {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function longestConsecutiveDates(
  dates: string[],
  recurrence: 'daily' | 'weekly' | 'monthly' | 'none',
  recurrenceInterval = 1,
  calendar: StreakPauseCalendar = NO_PAUSES,
  recurrenceDays: readonly number[] = [],
  recurrenceAnchorDate?: Date | string | null
) {
  const unique = streakDates(dates, calendar).sort();
  if (unique.length === 0) return 0;
  if (recurrence === 'none') return 1;
  let longest = 1;
  let current = 1;
  for (let index = 1; index < unique.length; index++) {
    const consecutive = areConsecutiveOccurrences(
      unique[index - 1]!,
      unique[index]!,
      {
        recurrence,
        recurrenceInterval,
        recurrenceDays,
        recurrenceAnchorDate,
      },
      calendar
    );
    if (consecutive) current++;
    else current = 1;
    longest = Math.max(longest, current);
  }
  return longest;
}

export function currentConsecutiveDates(
  dates: string[],
  today: string,
  rule: StreakRule,
  calendar: StreakPauseCalendar = NO_PAUSES
): number {
  const unique = streakDates(dates, calendar).sort();
  if (unique.length === 0) return 0;

  let current = 1;
  for (let index = unique.length - 1; index > 0; index--) {
    if (
      !areConsecutiveOccurrences(
        unique[index - 1]!,
        unique[index]!,
        rule,
        calendar
      )
    ) {
      break;
    }
    current++;
  }

  return hasMissedOccurrence(unique.at(-1)!, today, rule, calendar)
    ? 0
    : current;
}

export function streakDates(
  dates: readonly string[],
  calendar: StreakPauseCalendar = NO_PAUSES
): string[] {
  return [...new Set(dates)].filter((date) => !isPausedDate(date, calendar));
}

export function isPausedDate(
  date: string,
  calendar: StreakPauseCalendar = NO_PAUSES
): boolean {
  const weekday = new Date(`${date}T00:00:00.000Z`).getUTCDay() || 7;
  return (
    calendar.daysOff.includes(weekday) ||
    calendar.vacationPeriods.some(
      (period) =>
        period.startedOn <= date &&
        (period.endedOn === null || date < period.endedOn)
    )
  );
}

function areConsecutiveOccurrences(
  previous: string,
  next: string,
  rule: StreakRule,
  calendar: StreakPauseCalendar
): boolean {
  let expected = nextOccurrenceDate(previous, rule);
  while (expected < next) {
    if (!isPausedDate(expected, calendar)) return false;
    expected = nextOccurrenceDate(expected, rule);
  }
  return expected === next && !isPausedDate(next, calendar);
}

function hasMissedOccurrence(
  lastCompletedOn: string,
  today: string,
  rule: StreakRule,
  calendar: StreakPauseCalendar
): boolean {
  let expected = nextOccurrenceDate(lastCompletedOn, rule);
  while (expected < today) {
    if (!isPausedDate(expected, calendar)) return true;
    expected = nextOccurrenceDate(expected, rule);
  }
  return false;
}

function nextOccurrenceDate(date: string, rule: StreakRule): string {
  const interval = rule.recurrenceInterval ?? 1;
  if (rule.recurrence === 'daily' && interval > 1) {
    return addDays(date, interval);
  }
  return getNextOccurrence(
    date,
    rule.recurrence,
    'UTC',
    rule.recurrenceDays ?? [],
    interval,
    rule.recurrenceAnchorDate
  )
    .toISOString()
    .slice(0, 10);
}

export function diffDays(left: string, right: string) {
  return Math.round(
    (Date.parse(`${right}T00:00:00Z`) - Date.parse(`${left}T00:00:00Z`)) /
      86_400_000
  );
}
