import { TaskNotFoundError } from '../task-crud/errors/task-not-found.error';
import { TaskArchivedError } from '../shared/errors/task-archived.error';
import type { TaskRecord } from '../shared/models/task.model';
import { toTaskModel } from '../shared/models/task.model';
import type { TaskScheduleUpdateInput } from './task-scheduling.types';
import type { RescheduleRequest } from './utils/reschedule-dates.util';

/** A repeating task can't be postponed: it isn't repeating, or its series has ended. */
export class TaskCannotBePostponedError extends Error {
  constructor(readonly reason: 'not-recurring' | 'series-ended') {
    super(
      reason === 'not-recurring'
        ? 'Only repeating tasks can be postponed'
        : 'This task has no later occurrence'
    );
    this.name = 'TaskCannotBePostponedError';
  }
}

export type TaskSchedulingDependencies = {
  updateTaskSchedule: (
    taskId: number,
    userId: string,
    input: TaskScheduleUpdateInput
  ) => Promise<TaskRecord | null>;
  rescheduleTask: (
    taskId: number,
    userId: string,
    request: RescheduleRequest
  ) => Promise<
    { task: TaskRecord } | { error: 'not-recurring' | 'series-ended' } | null
  >;
  previewPostponeDate: (
    taskId: number,
    userId: string
  ) => Promise<
    { date: string } | { error: 'not-recurring' | 'series-ended' } | null
  >;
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

  /** Moves the task (or this occurrence) to a day, or postpones it to its next occurrence. */
  async reschedule(
    task: TaskRecord,
    userId: string,
    request: RescheduleRequest
  ) {
    this.assertTaskActive(task);
    const result = await this.dependencies.rescheduleTask(
      task.id,
      userId,
      request
    );
    if (!result) {
      throw new TaskNotFoundError();
    }
    if ('error' in result) {
      throw new TaskCannotBePostponedError(result.error);
    }
    return toTaskModel(result.task);
  }

  /** The day Postpone would move a repeating task to, without moving it. */
  async postponeDate(task: TaskRecord, userId: string) {
    this.assertTaskActive(task);
    const result = await this.dependencies.previewPostponeDate(task.id, userId);
    if (!result) {
      throw new TaskNotFoundError();
    }
    if ('error' in result) {
      throw new TaskCannotBePostponedError(result.error);
    }
    return { date: result.date };
  }

  private assertTaskActive(task: TaskRecord) {
    if (task.archivedAt !== null) {
      throw new TaskArchivedError();
    }
  }
}
