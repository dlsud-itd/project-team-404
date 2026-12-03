import type { Task } from '../types/task.types';

/**
 * The day a task is due, as the task form shows it. A one-off task is due on its end date. A
 * repeating task has no end date (the server keeps it null), so each occurrence is due on its own
 * day: its start date.
 */
export function taskDueDate(
  task: Pick<Task, 'dueDate' | 'scheduledDate' | 'isRecurring'>,
): string | null {
  return task.dueDate ?? (task.isRecurring ? task.scheduledDate : null);
}
