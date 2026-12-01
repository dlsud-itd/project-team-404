import { TaskNotFoundError } from '../task-crud/errors/task-not-found.error';
import { TaskArchivedError } from '../shared/errors/task-archived.error';
import type { TaskRecord } from '../shared/models/task.model';
import { toTaskModel } from '../shared/models/task.model';
import type { TaskScheduleUpdateInput } from './task-scheduling.types';

export type TaskSchedulingDependencies = {
  updateTaskSchedule: (
    taskId: number,
    userId: string,
    input: TaskScheduleUpdateInput
  ) => Promise<TaskRecord | null>;
};

export class TaskSchedulingService {
  constructor(private readonly dependencies: TaskSchedulingDependencies) {}

  async setScheduledDate(
    task: TaskRecord,
    userId: string,
    scheduledDate: string | null
  ) {
    this.assertTaskActive(task);
    const updated = await this.dependencies.updateTaskSchedule(
      task.id,
      userId,
      {
        scheduledDate,
      }
    );
    if (!updated) {
      throw new TaskNotFoundError();
    }
    return toTaskModel(updated);
  }

  async setDueDate(task: TaskRecord, userId: string, dueDate: string | null) {
    this.assertTaskActive(task);
    const updated = await this.dependencies.updateTaskSchedule(
      task.id,
      userId,
      {
        dueDate,
      }
    );
    if (!updated) {
      throw new TaskNotFoundError();
    }
    return toTaskModel(updated);
  }

  async setRecurrence(
    task: TaskRecord,
    userId: string,
    recurrence: 'none' | 'daily' | 'weekly' | 'monthly' | null,
    rule: Pick<
      TaskScheduleUpdateInput,
      | 'recurrenceDays'
      | 'recurrenceInterval'
      | 'recurrenceEndDate'
      | 'scheduledDate'
    > = {}
  ) {
    this.assertTaskActive(task);
    const updated = await this.dependencies.updateTaskSchedule(
      task.id,
      userId,
      {
        recurrence,
        ...rule,
        ...(rule.recurrenceDays === undefined && recurrence !== task.recurrence
          ? { recurrenceDays: [] }
          : {}),
      }
    );
    if (!updated) {
      throw new TaskNotFoundError();
    }
    return toTaskModel(updated);
  }

  private assertTaskActive(task: TaskRecord) {
    if (task.archivedAt !== null) {
      throw new TaskArchivedError();
    }
  }
}
