import { PRIORITY_NAMES } from '../types/task.types';
import type { ApiTask, Task } from '../types/task.types';

/** A task as the API sends it, for flushing realistic replies in specs. */
export function asApiTask(task: Task): ApiTask {
  return {
    id: task.taskId,
    projectId: task.projectId,
    ...(task.statusId === undefined ? {} : { statusId: task.statusId }),
    ...(task.status ? { status: task.status } : {}),
    ...(task.manualPosition === undefined ? {} : { manualPosition: task.manualPosition }),
    title: task.title,
    description: task.description,
    priority: PRIORITY_NAMES[task.priorityId],
    scheduledDate: task.scheduledDate,
    dueDate: task.dueDate,
    recurrence: task.recurrence,
    recurrenceDays: task.recurrenceDays,
    recurrenceInterval: task.recurrenceInterval ?? 1,
    recurrenceEndDate: task.recurrenceEndDate,
    isDone: task.completedAt !== null,
    doneAt: task.completedAt,
    createdAt: task.createdAt ?? '2026-09-01T00:00:00.000Z',
    updatedAt: task.updatedAt ?? '2026-09-01T00:00:00.000Z',
    labels: task.labels.map(({ labelId, name, color }) => ({ id: labelId, name, color })),
  };
}
