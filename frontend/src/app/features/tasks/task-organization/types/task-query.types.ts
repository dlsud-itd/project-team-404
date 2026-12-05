/** The end-date choices in the filter bar; 'custom' uses dueFrom and dueTo. */
export type DuePreset =
  | 'today'
  | 'tomorrow'
  | 'next7'
  | 'this-week'
  | 'this-month'
  | 'next-month'
  | 'this-year'
  | 'after-today'
  | 'overdue'
  | 'none'
  | 'custom';

export type TaskStatusFilter = 'all' | 'active' | 'completed';

export type LabelMatch = 'any' | 'all';

export type SortDirection = 'asc' | 'desc';

/** Fields GET /api/tasks can order by. */
export type TaskSortField =
  'dueDate' | 'scheduledDate' | 'priority' | 'title' | 'createdAt' | 'updatedAt';

/** What the task list is filtered and sorted by. It lives in the URL; see task-query-params.util. */
export interface TaskQuery {
  /** One project, whose own page this is, or null. */
  projectId: number | null;
  /** Several projects picked in the filter; a task in any of them matches. Empty with projectId. */
  projectIds: number[];
  /** Priority level names in lower case; a task matches any of them. */
  priorities: string[];
  labelIds: number[];
  /** Whether a task needs any or all of labelIds. */
  labelMatch: LabelMatch;
  /** Configured task status IDs; an empty selection means all statuses. */
  statusIds: number[];
  due: DuePreset | null;
  /** YYYY-MM-DD date bounds. dueFrom can refine a preset; either bound may be missing. */
  dueFrom: string | null;
  dueTo: string | null;
  /** true = repeating only, false = one-time only, null = both. */
  recurring: boolean | null;
  status: TaskStatusFilter;
  /** null keeps the project's own order. */
  orderBy: TaskSortField | null;
  orderDirection: SortDirection;
}

export const DEFAULT_TASK_QUERY: Readonly<TaskQuery> = {
  projectId: null,
  projectIds: [],
  priorities: [],
  labelIds: [],
  labelMatch: 'any',
  statusIds: [],
  due: null,
  dueFrom: null,
  dueTo: null,
  recurring: null,
  status: 'all',
  orderBy: null,
  orderDirection: 'asc',
};
