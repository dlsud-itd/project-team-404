import {
  addDays,
  currentConsecutiveDates,
  isPausedDate,
  longestConsecutiveDates,
  streakDates,
  type StreakPauseCalendar,
} from '../../tasks/task-streaks/streak.util';

/** Each task ticked off earns a point, up to this many points a day. */
export const DAILY_POINT_QUOTA = 5;

export interface DailyStreakDay {
  date: string;
  done: boolean;
  /** Points earned that day: one per task, at most `DAILY_POINT_QUOTA`. */
  points: number;
  /** A day off or a vacation day: it neither counts nor breaks the streak. */
  paused: boolean;
}

export interface DailyStreakSummary {
  currentStreak: number;
  longestStreak: number;
  doneToday: boolean;
  /** Points earned today, at most `dailyQuota`. */
  pointsToday: number;
  /** All points earned, every day's capped at `dailyQuota`. */
  totalPoints: number;
  dailyQuota: number;
  /** The last `dayCount` days, oldest first, ending today. */
  days: DailyStreakDay[];
}

/**
 * The user's points and daily streak.
 *
 * `taskDays` holds one date per task that is ticked off: the first day it was ever ticked, so
 * ticking a task again on a later day never counts it twice. Each earns a point on that day, up
 * to `DAILY_POINT_QUOTA` a day; past that, more tasks earn nothing more.
 *
 * A day counts toward the streak when it has a point. Today only adds to the streak once
 * something is done; until then the streak runs through yesterday and is still alive. Days off
 * and vacation days are skipped, as for task streaks.
 */
export function dailyStreakSummary(
  taskDays: readonly string[],
  today: string,
  calendar: StreakPauseCalendar,
  dayCount = 28
): DailyStreakSummary {
  const tasksPerDay = new Map<string, number>();
  for (const date of taskDays) {
    if (date > today) continue;
    tasksPerDay.set(date, (tasksPerDay.get(date) ?? 0) + 1);
  }
  const pointsOn = (date: string) =>
    Math.min(tasksPerDay.get(date) ?? 0, DAILY_POINT_QUOTA);

  const dates = streakDates([...tasksPerDay.keys()], calendar);
  let totalPoints = 0;
  for (const date of tasksPerDay.keys()) totalPoints += pointsOn(date);

  return {
    currentStreak: currentConsecutiveDates(
      dates,
      today,
      { recurrence: 'daily' },
      calendar
    ),
    longestStreak: longestConsecutiveDates(dates, 'daily', 1, calendar),
    doneToday: tasksPerDay.has(today),
    pointsToday: pointsOn(today),
    totalPoints,
    dailyQuota: DAILY_POINT_QUOTA,
    days: Array.from({ length: dayCount }, (_, index) => {
      const date = addDays(today, index - dayCount + 1);
      return {
        date,
        done: tasksPerDay.has(date),
        points: pointsOn(date),
        paused: isPausedDate(date, calendar),
      };
    }),
  };
}
