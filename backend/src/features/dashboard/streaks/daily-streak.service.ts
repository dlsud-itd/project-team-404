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

  /** The user's daily streak, from the days they ticked off a task that is still done. */
  async getDailyStreak(
    userId: string
  ): Promise<DailyStreakSummary & { timezone: string }> {
    const [owner, calendar, events] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { timezone: true },
      }),
      this.taskStreaks.pauseCalendar(userId),
      prisma.taskCompletionEvent.findMany({
        // A task ticked off and then unticked again doesn't count.
        where: { userId, task: { deletedAt: null, isDone: true } },
        select: { completedOn: true },
      }),
    ]);
    const timezone = owner?.timezone ?? 'UTC';
    const summary = dailyStreakSummary(
      events.map((event) => event.completedOn.toISOString().slice(0, 10)),
      localDateString(timezone),
      calendar,
      RECENT_DAYS
    );
    return { ...summary, timezone };
  }
}
