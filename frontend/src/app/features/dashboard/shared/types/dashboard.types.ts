import type { ApiTask, Task } from '../../../tasks/shared/types/task.types';

/** Body of GET /api/dashboard/current-upcoming-tasks and GET /api/dashboard/overdue-tasks. */
export interface DashboardTasksResponse {
  tasks: ApiTask[];
  /** Sprint 5: every matching task before the server's limit. Older servers leave it out. */
  total?: number;
}

/** A dashboard list: the tasks sent, and how many match in all. */
export interface DashboardTaskList {
  tasks: Task[];
  /** At least tasks.length; more when the server capped the list. */
  total: number;
}

/** How many days after today the current & upcoming list covers when no count is given. */
export const DEFAULT_UPCOMING_DAYS = 7;
/** The most days the API accepts for the current & upcoming list. */
export const MAX_UPCOMING_DAYS = 30;

/** A failed dashboard request, turned into something a section can show. */
export interface DashboardError {
  message: string;
}

/** One day in the daily streak strip. */
export interface DailyStreakDay {
  /** Local date, YYYY-MM-DD. */
  date: string;
  /** At least one task was ticked off that day. */
  done: boolean;
  /** Points earned that day: one per task, at most the daily quota. */
  points: number;
  /** A day off or a vacation day: it neither counts nor breaks the streak. */
  paused: boolean;
}

/**
 * Points and the daily streak, from GET /api/dashboard/daily-streak. Each task ticked off earns
 * a point on the first day it was ticked, up to `dailyQuota` points a day; the streak is days
 * in a row with at least one point.
 */
export interface DailyStreak {
  currentStreak: number;
  longestStreak: number;
  doneToday: boolean;
  /** Points earned today, at most `dailyQuota`. */
  pointsToday: number;
  /** All points earned, each day's capped at `dailyQuota`. */
  totalPoints: number;
  /** The most points a day can earn (5). */
  dailyQuota: number;
  /** The last few weeks, oldest first, ending today. */
  days: DailyStreakDay[];
  timezone: string;
}

/** The streak shows once it reaches this many days. */
export const DAILY_STREAK_MIN_DAYS = 3;
