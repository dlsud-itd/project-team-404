import { PRIORITY_NAMES } from '../../shared/types/task.types';
import type {
  ApiTask,
  ApiTaskPriority,
  ApiTaskPriorityLevel,
  CreateTaskBody,
  PriorityField,
  CreateTaskRequest,
  Task,
  UpdateTaskBody,
  UpdateTaskRequest,
} from '../../shared/types/task.types';

/** Finds the Sprint 3 name for a level id, or undefined when the level must be sent by id. */
export type LegacyPriorityLookup = (priorityId: number) => ApiTaskPriority | undefined;

const builtInName: LegacyPriorityLookup = (priorityId) => PRIORITY_NAMES[priorityId];

function toPriorityId(priority: ApiTaskPriority | ApiTaskPriorityLevel): number {
  if (typeof priority === 'object') return priority.id;
  return Number(Object.keys(PRIORITY_NAMES).find((id) => PRIORITY_NAMES[+id] === priority));
}

function priorityField(priorityId: number, legacyName: LegacyPriorityLookup): PriorityField {
  const name = legacyName(priorityId);
  return name ? { priority: name } : { priorityId };
}

/**
 * Turns a task from the API into the shape the app uses. Older servers leave out archive and
 * manual-position fields.
 */
export function toTask(task: ApiTask): Task {
  const recurrence = task.recurrence ?? 'none';
  return {
    taskId: task.id,
    // A task loses its project when that project is deleted; 0 is never a real project id.
    projectId: task.projectId ?? 0,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
    ...(task.statusId !== undefined || task.status !== undefined
      ? { statusId: task.statusId ?? task.status?.id ?? null }
      : {}),
    ...(task.status
      ? {
          status: {
            ...task.status,
            category: task.status.category ?? 'todo',
          },
        }
      : {}),
    priorityId: toPriorityId(task.priority),
    ...(typeof task.priority === 'object' ? { prioritySortOrder: task.priority.sortOrder } : {}),
    title: task.title,
    description: task.description,
    scheduledDate: task.scheduledDate,
    dueDate: task.dueDate,
    recurrence,
    recurrenceDays:
      recurrence === 'weekly' || recurrence === 'monthly' ? (task.recurrenceDays ?? []) : [],
    recurrenceInterval: recurrence === 'monthly' ? (task.recurrenceInterval ?? 1) : 1,
    recurrenceEndDate: recurrence === 'none' ? null : (task.recurrenceEndDate ?? null),
    completedAt: task.doneAt ?? (task.isDone ? task.updatedAt : null),
    sortOrder: 0,
    ...(task.manualPosition !== undefined ? { manualPosition: task.manualPosition } : {}),
    isRecurring: recurrence !== 'none',
    isArchived: task.isArchived ?? Boolean(task.archivedAt),
    ...(task.archivedAt ? { archivedAt: task.archivedAt } : {}),
    labels: task.labels.map(({ id, name, color, isArchived, archivedAt }) => ({
      labelId: id,
      name,
      color,
      ...(isArchived || archivedAt ? { isArchived: true } : {}),
    })),
  };
}

export function toCreateTaskBody(
  { priorityId, statusId, ...rest }: CreateTaskRequest,
  legacyName: LegacyPriorityLookup = builtInName,
): CreateTaskBody {
  return {
    ...rest,
    ...(statusId === undefined || statusId === null ? {} : { statusId }),
    ...priorityField(priorityId, legacyName),
  };
}

export function toUpdateTaskBody(
  { priorityId, completedAt, ...rest }: UpdateTaskRequest,
  legacyName: LegacyPriorityLookup = builtInName,
): UpdateTaskBody {
  return {
    ...rest,
    ...(priorityId === undefined ? {} : priorityField(priorityId, legacyName)),
    ...(completedAt === undefined ? {} : { isDone: completedAt !== null, doneAt: completedAt }),
  };
}
