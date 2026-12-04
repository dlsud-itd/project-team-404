import { prisma } from '../../../shared/db/prisma.client';
import { localDateString } from '../../tasks/task-streaks/streak.util';
import { TaskStreaksService } from '../../tasks/task-streaks/task-streaks.service';
import {
  dailyStreakSummary,
  type DailyStreakSummary,
} from './daily-streak.util';

/** How many recent days the summary lists, for the Streak page's calendar strip. */
const RECENT_DAYS = 28;

export class DailyStreakService {
  private readonly taskStreaks = new TaskStreaksService();

  /**
   * The user's points and daily streak. Each task that is still done counts once, on the first
   * day it was ever ticked off, however often it was unticked and ticked again since.
   */
  async getDailyStreak(
    userId: string
  ): Promise<DailyStreakSummary & { timezone: string }> {
    const [owner, calendar, firstDays] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { timezone: true },
      }),
      this.taskStreaks.pauseCalendar(userId),
      prisma.taskCompletionEvent.groupBy({
        by: ['taskId'],
        // A task ticked off and then unticked again doesn't count.
        where: { userId, task: { deletedAt: null, isDone: true } },
        _min: { completedOn: true },
      }),
    ]);
    const timezone = owner?.timezone ?? 'UTC';
    const summary = dailyStreakSummary(
      firstDays.flatMap(({ _min }) =>
        _min.completedOn ? [_min.completedOn.toISOString().slice(0, 10)] : []
      ),
      localDateString(timezone),
      calendar,
      RECENT_DAYS
    );
    return { ...summary, timezone };
  }
}
