import { prisma } from '../../../shared/db/prisma.client';
import {
  currentConsecutiveDates,
  localDateString,
  longestConsecutiveDates,
  streakDates,
  type StreakPauseCalendar,
  type StreakRule,
} from './streak.util';
import { getNextOccurrence } from '../task-scheduling/utils/next-occurrence.util';

export class TaskStreaksService {
  async getTaskStreak(taskId: number, userId: string) {
    const task = await prisma.task.findFirst({
      where: {
        id: taskId,
        userId,
        deletedAt: null,
        archivedAt: null,
        OR: [
          { projectId: null },
          { project: { is: { isArchived: false, deletedAt: null } } },
        ],
      },
      include: { completionEvents: true },
    });
    if (!task) return null;

    const [owner, calendar] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { timezone: true },
      }),
      this.pauseCalendar(userId),
    ]);
    const timezone = owner?.timezone ?? 'UTC';
    const today = localDateString(timezone);

    const events =
      task.recurrenceSeriesId !== null
        ? await prisma.taskCompletionEvent.findMany({
            where: { userId, seriesId: task.recurrenceSeriesId },
          })
        : task.completionEvents;
    const dates = streakDates(
      events.map((event) => event.completedOn.toISOString().slice(0, 10)),
      calendar
    ).sort();

    const recurring = task.recurrence !== null && task.recurrence !== 'none';
    if (!recurring) {
      if (dates.length === 0) {
        return {
          taskId,
          currentStreak: 0,
          longestStreak: 0,
          lastCompletedOn: null,
          nextOccurrenceOn: null,
          timezone,
        };
      }
      return {
        taskId,
        currentStreak: task.isDone ? 1 : 0,
        longestStreak: 1,
        lastCompletedOn: dates.at(-1)!,
        nextOccurrenceOn: null,
        timezone,
      };
    }

    const recurrence = task.recurrence as 'daily' | 'weekly' | 'monthly';
    const recurrenceInterval = task.recurrenceInterval ?? 1;
    const rule: StreakRule = {
      recurrence,
      recurrenceDays: task.recurrenceDays ?? [],
      recurrenceInterval,
      recurrenceAnchorDate: task.recurrenceAnchorDate,
    };
    const longestStreak = longestConsecutiveDates(
      dates,
      recurrence,
      recurrenceInterval,
      calendar,
      task.recurrenceDays ?? [],
      task.recurrenceAnchorDate
    );
    const lastCompletedOn = dates.at(-1) ?? null;
    const currentStreak = currentConsecutiveDates(dates, today, rule, calendar);

    const nextOccurrenceOn =
      lastCompletedOn === null
        ? null
        : recurringNextDate(lastCompletedOn, timezone, rule);

    return {
      taskId,
      currentStreak,
      longestStreak,
      lastCompletedOn,
      nextOccurrenceOn:
        nextOccurrenceOn && nextOccurrenceOn >= today ? nextOccurrenceOn : null,
      ...(recurrenceInterval === 1 ? {} : { recurrenceInterval }),
      timezone,
    };
  }

  async listDashboardStreaks(userId: string, limit: number) {
    const [owner, calendar] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { timezone: true },
      }),
      this.pauseCalendar(userId),
    ]);
    const timezone = owner?.timezone ?? 'UTC';
    const today = localDateString(timezone);
    const tasks = await prisma.task.findMany({
      where: {
        userId,
        deletedAt: null,
        archivedAt: null,
        recurrence: { not: 'none' },
        recurrenceSeriesId: { not: null },
        OR: [
          { projectId: null },
          { project: { is: { isArchived: false, deletedAt: null } } },
        ],
      },
      orderBy: { id: 'asc' },
    });

    const series = new Map<string, (typeof tasks)[number]>();
    for (const task of tasks) {
      if (task.recurrenceSeriesId && !series.has(task.recurrenceSeriesId)) {
        series.set(task.recurrenceSeriesId, task);
      }
    }

    const result = [];
    for (const [seriesId, task] of series) {
      const events = await prisma.taskCompletionEvent.findMany({
        where: { userId, seriesId },
      });
      if (events.length === 0) continue;
      const dates = streakDates(
        events.map((event) => event.completedOn.toISOString().slice(0, 10)),
        calendar
      ).sort();
      const recurrence = task.recurrence as 'daily' | 'weekly' | 'monthly';
      const recurrenceInterval = task.recurrenceInterval ?? 1;
      const rule: StreakRule = {
        recurrence,
        recurrenceDays: task.recurrenceDays,
        recurrenceInterval,
        recurrenceAnchorDate: task.recurrenceAnchorDate,
      };
      const lastCompletedOn = dates.at(-1) ?? null;
      const nextOccurrenceOn = recurringNextDate(
        lastCompletedOn,
        timezone,
        rule
      );
      result.push({
        taskId: task.id,
        title: task.title,
        currentStreak: currentConsecutiveDates(dates, today, rule, calendar),
        longestStreak: longestConsecutiveDates(
          dates,
          recurrence,
          recurrenceInterval,
          calendar,
          task.recurrenceDays,
          task.recurrenceAnchorDate
        ),
        lastCompletedOn,
        nextOccurrenceOn:
          nextOccurrenceOn && nextOccurrenceOn >= today
            ? nextOccurrenceOn
            : null,
        ...(recurrenceInterval === 1 ? {} : { recurrenceInterval }),
      });
    }
    return result
      .sort(
        (left, right) =>
          (right.lastCompletedOn ?? '').localeCompare(
            left.lastCompletedOn ?? ''
          ) || left.taskId - right.taskId
      )
      .slice(0, limit);
  }

  /** The user's days off and vacations, which pause every streak. */
  async pauseCalendar(userId: string): Promise<StreakPauseCalendar> {
    const [settings, periods] = await Promise.all([
      prisma.userSetting.findUnique({
        where: { userId },
        select: { daysOff: true },
      }),
      prisma.userVacationPeriod.findMany({
        where: { userId },
        orderBy: { startedOn: 'asc' },
        select: { startedOn: true, endedOn: true },
      }),
    ]);
    return {
      daysOff: settings?.daysOff ?? [],
      vacationPeriods: periods.map(({ startedOn, endedOn }) => ({
        startedOn: startedOn.toISOString().slice(0, 10),
        endedOn: endedOn?.toISOString().slice(0, 10) ?? null,
      })),
    };
  }
}

function recurringNextDate(
  date: string | null,
  timezone: string,
  rule: StreakRule
): string | null {
  if (!date) return null;
  return getNextOccurrence(
    date,
    rule.recurrence,
    timezone,
    [...(rule.recurrenceDays ?? [])],
    rule.recurrenceInterval,
    rule.recurrenceAnchorDate
  )
    .toISOString()
    .slice(0, 10);
}
