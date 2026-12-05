import type {
  TaskRecurrence,
  TaskScheduleChanges,
} from '../../task-scheduling/types/task-scheduling.types';

/** A label attached to a task. */
export interface TaskLabel {
  labelId: number;
  name: string;
  /** Hex color such as #2563EB, or null for none. */
  color: string | null;
  /** True when the label was archived after it was put on the task; shown greyed. */
  isArchived?: boolean;
}

/** The Sprint 3 priority names, still accepted and sent by older servers. */
export type ApiTaskPriority = 'high' | 'medium' | 'low';
export type TaskStatusCategory = 'todo' | 'in_progress' | 'complete';

/** A task's priority as Sprint 5 servers send it: one of the user's own levels. */
export interface ApiTaskPriorityLevel {
  id: number;
  name: string;
  color: string | null;
  sortOrder: number;
}

/** How a request names a priority: by Sprint 3 name for older servers, otherwise by level id. */
export type PriorityField = { priority: ApiTaskPriority } | { priorityId: number };

/** A task as /api/tasks sends it. See toTask for the shape the app uses. */
export interface ApiTask {
  id: number;
  projectId: number | null;
  statusId?: number | null;
  status?: {
    id: number;
    name: string;
    color: string | null;
    category?: TaskStatusCategory;
  } | null;
  position?: number;
  manualPosition?: number;
  title: string;
  description: string | null;
  priority: ApiTaskPriority | ApiTaskPriorityLevel;
  scheduledDate: string | null;
  dueDate: string | null;
  recurrence: TaskRecurrence | null;
  /** 0–6 for weekly, or 1–31 and 32 (last day) for monthly; may be missing from older servers. */
  recurrenceDays?: number[];
  /** Monthly interval, defaulting to one on older servers. */
  recurrenceInterval?: number;
  /** YYYY-MM-DD; may be missing from older servers. */
  recurrenceEndDate?: string | null;
  isDone: boolean;
  doneAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** Sprint 5: archived tasks are read-only until restored. */
  isArchived?: boolean;
  archivedAt?: string | null;
  labels: {
    id: number;
    name: string;
    color: string | null;
    isArchived?: boolean;
    archivedAt?: string | null;
  }[];
}

/** A task as the app uses it. */
export interface Task {
  taskId: number;
  projectId: number;
  /** ISO instants; present on tasks returned by the task APIs. */
  createdAt?: string;
  updatedAt?: string;
  statusId?: number | null;
  status?: {
    id: number;
    name: string;
    color: string | null;
    category?: TaskStatusCategory;
  } | null;
  /** One of the user's priority levels; PrioritiesStore has its name, color and order. */
  priorityId: number;
  /** The user's configured order for the priority; used to order dashboard task groups. */
  prioritySortOrder?: number;
  title: string;
  description: string | null;
  /** Start date, YYYY-MM-DD, or null when the task has none. */
  scheduledDate: string | null;
  /** End date (when the task is due), YYYY-MM-DD, or null when the task has none. */
  dueDate: string | null;
  recurrence: TaskRecurrence;
  /** Weekdays for weekly repeats; days 1–31 and 32 (last day) for monthly repeats. */
  recurrenceDays: number[];
  recurrenceInterval?: number;
  /** YYYY-MM-DD, the last day a repeating task may fall on; null repeats forever. */
  recurrenceEndDate: string | null;
  /** Completion timestamp, or null while the task is open. */
  completedAt: string | null;
  sortOrder: number;
  manualPosition?: number;
  isRecurring: boolean;
  isArchived: boolean;
  /** ISO instant the task was archived; left out while it is active. */
  archivedAt?: string | null;
  labels: TaskLabel[];
}

/** A new task. Optional fields are null, never empty strings. */
export interface CreateTaskRequest {
  /** Omit to put the task in the Inbox. */
  projectId?: number;
  statusId?: number | null;
  priorityId: number;
  title: string;
  description: string | null;
  scheduledDate?: string | null;
  dueDate: string | null;
  recurrence: TaskRecurrence;
  recurrenceDays: number[];
  recurrenceInterval?: number;
  recurrenceEndDate: string | null;
}

/** Body of POST /api/tasks. */
export type CreateTaskBody = Omit<CreateTaskRequest, 'priorityId'> & PriorityField;

/** The details that changed in an edit. */
export interface UpdateTaskRequest {
  projectId?: number;
  statusId?: number | null;
  title?: string;
  description?: string | null;
  priorityId?: number;
  completedAt?: string | null;
}

/** Body of PUT /api/tasks/{taskId}. */
export type UpdateTaskBody = Omit<UpdateTaskRequest, 'priorityId' | 'completedAt'> &
  Partial<{ priority: ApiTaskPriority; priorityId: number }> & {
    isDone?: boolean;
    doneAt?: string | null;
  };

/** A task was marked done (completedAt set) or reopened (completedAt null). */
export interface TaskCompletion {
  taskId: number;
  completedAt: string | null;
  statusId?: number | null;
  status?: Task['status'];
}

export interface UpdateTaskResponse {
  id: number;
  isDone: boolean;
  doneAt: string | null;
  position: number;
  updatedAt: string;
  statusId?: number | null;
  status?: {
    id: number;
    name: string;
    color: string | null;
    category: TaskStatusCategory;
  } | null;
}

/** Everything an edit form can change, split by the service that saves it. */
export interface TaskChanges {
  details: UpdateTaskRequest;
  schedule: TaskScheduleChanges;
}

export interface DeleteTaskResponse {
  message: string;
}

export type TaskField =
  | 'title'
  | 'description'
  | 'priorityId'
  | 'projectId'
  | 'statusId'
  | 'scheduledDate'
  | 'dueDate'
  | 'recurrence'
  | 'recurrenceDays'
  | 'recurrenceInterval'
  | 'recurrenceEndDate';

/** A failed task request, turned into something a page can show. */
export interface TaskError {
  message: string;
  /** The form field the server rejected, when it can be told from the message. */
  field?: TaskField;
  /** The task no longer exists or belongs to someone else. */
  notFound: boolean;
}

/** The same limit as a project's name. The server allows up to 200. */
export const TASK_TITLE_MAX_LENGTH = 150;
/** The server refuses longer descriptions (create and update task validators). */
export const TASK_DESCRIPTION_MAX_LENGTH = 1000;

/**
 * The Sprint 3 name of each built-in level id (tbl_priority_level), for talking to servers that
 * predate per-user priorities. PrioritiesStore decides when these are used.
 */
export const PRIORITY_NAMES: Readonly<Record<number, ApiTaskPriority>> = {
  1: 'high',
  2: 'medium',
  3: 'low',
};
