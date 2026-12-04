import type { Prisma } from '@prisma/client';

type PrismaTaskRecord = Prisma.TaskGetPayload<{
  include: {
    priorityLevel: true;
    taskLabels: { include: { label: true } };
  };
}>;
export type TaskRecord = Omit<
  PrismaTaskRecord,
  | 'recurrenceSeriesId'
  | 'manualPosition'
  | 'boardStatus'
  | 'recurrenceInterval'
  | 'recurrenceAnchorDate'
  | 'statusId'
> & {
  recurrenceSeriesId?: string | null;
  manualPosition?: number;
  recurrenceInterval?: number;
  recurrenceAnchorDate?: Date | null;
  statusId?: number | null;
  status?: {
    id: number;
    name: string;
    color: string | null;
    category: 'todo' | 'in_progress' | 'complete';
  } | null;
};
export type Task = Omit<
  TaskRecord,
  | 'userId'
  | 'deletedAt'
  | 'scheduledDate'
  | 'dueDate'
  | 'recurrenceSeriesId'
  | 'doneAt'
  | 'recurrenceEndDate'
  | 'recurrenceInterval'
  | 'recurrenceAnchorDate'
  | 'priorityId'
  | 'priorityLevel'
  | 'taskLabels'
  | 'status'
> & {
  isArchived: boolean;
  priority: TaskPriorityLevel;
  scheduledDate: string | null;
  dueDate: string | null;
  recurrence: TaskRecurrence | null;
  /** 0 = Sunday … 6 = Saturday for weekly; 1 … 28 or 32 (last day) for monthly repeats. */
  recurrenceDays: number[];
  recurrenceInterval: number;
  /** YYYY-MM-DD, the last day the task may repeat on; null repeats forever. */
  recurrenceEndDate: string | null;
  doneAt: string | null;
  labels: Label[];
  status: {
    id: number;
    name: string;
    color: string | null;
    category: 'todo' | 'in_progress' | 'complete';
  } | null;
};
export type TaskPriority = 'low' | 'medium' | 'high';
export type TaskRecurrence = 'none' | 'daily' | 'weekly' | 'monthly';
export type TaskPriorityLevel = {
  id: number;
  name: string;
  color: string | null;
  sortOrder: number;
};
export type Label = {
  id: number;
  name: string;
  color: string | null;
  isArchived: boolean;
  archivedAt: Date | null;
};

export function toTaskModel(task: TaskRecord): Task {
  return {
    id: task.id,
    projectId: task.projectId,
    statusId: task.statusId,
    position: task.position,
    ...(task.manualPosition !== undefined
      ? { manualPosition: task.manualPosition }
      : {}),
    title: task.title,
    description: task.description,
    priority: {
      id: task.priorityLevel.id,
      name: task.priorityLevel.name,
      color: task.priorityLevel.color?.trim() || null,
      sortOrder: task.priorityLevel.sortOrder,
    },
    scheduledDate: task.scheduledDate
      ? new Date(task.scheduledDate).toISOString().slice(0, 10)
      : null,
    dueDate: task.dueDate
      ? new Date(task.dueDate).toISOString().slice(0, 10)
      : null,
    recurrence: task.recurrence ?? null,
    recurrenceDays: task.recurrenceDays ?? [],
    recurrenceInterval: task.recurrenceInterval ?? 1,
    recurrenceEndDate: task.recurrenceEndDate
      ? new Date(task.recurrenceEndDate).toISOString().slice(0, 10)
      : null,
    isDone: task.isDone,
    doneAt: task.doneAt ? new Date(task.doneAt).toISOString() : null,
    isArchived: task.archivedAt !== null,
    archivedAt: task.archivedAt ? new Date(task.archivedAt) : null,
    createdAt: new Date(task.createdAt),
    updatedAt: new Date(task.updatedAt),
    labels: task.taskLabels.map(({ label }) => ({
      id: label.id,
      name: label.name,
      color: label.color?.trim() || null,
      isArchived: label.archivedAt !== null,
      archivedAt: label.archivedAt ? new Date(label.archivedAt) : null,
    })),
    status: task.status
      ? {
          id: task.status.id,
          name: task.status.name,
          color: task.status.color?.trim() || null,
          category: task.status.category,
        }
      : null,
  };
}
