import {
  addDays,
  currentConsecutiveDates,
  isPausedDate,
  longestConsecutiveDates,
  streakDates,
  type StreakPauseCalendar,
} from '../../tasks/task-streaks/streak.util';

export interface DailyStreakDay {
  date: string;
  done: boolean;
  /** A day off or a vacation day: it neither counts nor breaks the streak. */
  paused: boolean;
}

export interface DailyStreakSummary {
  currentStreak: number;
  longestStreak: number;
  doneToday: boolean;
  /** The last `dayCount` days, oldest first, ending today. */
  days: DailyStreakDay[];
}

/**
 * The user's daily streak: a day counts when at least one task was ticked off that day. Today
 * only adds to the streak once something is done; until then the streak runs through yesterday
 * and is still alive. Days off and vacation days are skipped, as for task streaks.
 */
export function dailyStreakSummary(
  completedOn: readonly string[],
  today: string,
  calendar: StreakPauseCalendar,
  dayCount = 28
): DailyStreakSummary {
  const dates = streakDates(completedOn, calendar).filter(
    (date) => date <= today
  );
  const done = new Set(dates);
  return {
    currentStreak: currentConsecutiveDates(
      dates,
      today,
      { recurrence: 'daily' },
      calendar
    ),
    longestStreak: longestConsecutiveDates(dates, 'daily', 1, calendar),
    doneToday: done.has(today),
    days: Array.from({ length: dayCount }, (_, index) => {
      const date = addDays(today, index - dayCount + 1);
      return {
        date,
        done: done.has(date),
        paused: isPausedDate(date, calendar),
      };
    }),
  };
}
