import type { TaskRecord } from '../../tasks/shared/models/task.model';
import { toDashboardTask } from '../current-upcoming-tasks/models/dashboard-task.model';
import { getDateWindow } from '../shared/utils/date-window.util';

export type OverdueTasksDependencies = {
  findUserTimezone(userId: string): Promise<string | null>;
  listOverdueTasks(userId: string, before: Date): Promise<TaskRecord[]>;
};

export class OverdueTasksService {
  constructor(
    private readonly dependencies: OverdueTasksDependencies,
    private readonly now: () => Date = () => new Date()
  ) {}

  async list(userId: string, asOf: Date = this.now()) {
    const timeZone =
      (await this.dependencies.findUserTimezone(userId)) ?? 'UTC';
    // A task is overdue once its end date is behind the user's today.
    const { startDate: today } = getDateWindow(timeZone, 0, asOf);

    const tasks = await this.dependencies.listOverdueTasks(
      userId,
      new Date(`${today}T00:00:00.000Z`)
    );
    // Oldest first by the day each task was due: its end date, or a repeat's occurrence day.
    // The sort is stable, so the query's tie-breakers (newest created, then id) still hold.
    return [...tasks]
      .sort((left, right) => dueTime(left) - dueTime(right))
      .map(toDashboardTask);
  }
}

function dueTime(task: TaskRecord): number {
  return (task.dueDate ?? task.scheduledDate)?.getTime() ?? 0;
}
