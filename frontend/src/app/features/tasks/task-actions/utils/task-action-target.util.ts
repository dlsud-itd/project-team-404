import type { Task } from '../../shared/types/task.types';
import type { TaskActionTarget } from '../task-actions.types';

/** The task actions' view of a full task. */
export function taskActionTarget(task: Task): TaskActionTarget {
  return {
    taskId: task.taskId,
    projectId: task.projectId,
    title: task.title,
    statusId: task.statusId ?? task.status?.id ?? null,
    isDone: task.completedAt !== null,
    isRecurring: task.isRecurring,
    recurrence: task.recurrence,
    priorityId: task.priorityId,
    dueDate: task.dueDate,
    labelIds: task.labels.map((label) => label.labelId),
  };
}
