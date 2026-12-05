import type { TaskRecord } from '../../shared/models/task.model';
import {
  getNextOccurrence,
  type TaskRecurrence,
} from '../utils/next-occurrence.util';

export class RecurrenceService {
  getNextOccurrence(
    currentDate: Date | string,
    recurrence: TaskRecurrence,
    timeZone = 'UTC',
    weekdays: readonly number[] = [],
    recurrenceInterval = 1,
    recurrenceAnchorDate?: Date | string | null
  ) {
    return getNextOccurrence(
      currentDate,
      recurrence,
      timeZone,
      weekdays,
      recurrenceInterval,
      recurrenceAnchorDate
    );
  }

  createNextOccurrence(task: TaskRecord, timeZone = 'UTC') {
    const currentDate = task.dueDate ?? task.scheduledDate;
    if (!task.recurrence || task.recurrence === 'none' || !currentDate) {
      return null;
    }

    const next = getNextOccurrence(
      currentDate,
      task.recurrence,
      timeZone,
      task.recurrence === 'weekly' || task.recurrence === 'monthly'
        ? (task.recurrenceDays ?? [])
        : [],
      task.recurrenceInterval ?? 1,
      task.recurrenceAnchorDate
    );
    // The repeat has ended: the next one would fall after its last day.
    if (task.recurrenceEndDate && next > new Date(task.recurrenceEndDate)) {
      return null;
    }
    return {
      ...task,
      scheduledDate: next.toISOString().slice(0, 10),
      dueDate: null,
      isDone: false,
      doneAt: null,
    };
  }
}
