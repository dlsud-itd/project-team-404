import { HttpErrorResponse } from '@angular/common/http';
import type { ParamMap, Params } from '@angular/router';
import { addDays } from '../../../dashboard/current-upcoming-tasks/utils/group-by-day.util';
import type { TaskListFilter } from '../../task-crud/services/task.service';
import type { SortOption } from '../components/sort-menu/sort-menu';
import {
  DEFAULT_TASK_QUERY,
  type DuePreset,
  type TaskQuery,
  type TaskSortField,
  type TaskStatusFilter,
} from '../types/task-query.types';

export const TASK_SORT_FIELDS: readonly TaskSortField[] = [
  'dueDate',
  'scheduledDate',
  'priority',
  'title',
  'createdAt',
  'updatedAt',
];
/** The task sort menu's choices; '' keeps the list's own order. */
export const TASK_SORT_OPTIONS: readonly SortOption[] = [
  { value: '', label: 'Default order' },
  { value: 'dueDate', label: 'Due Date' },
  { value: 'scheduledDate', label: 'Start date' },
  { value: 'priority', label: 'Priority' },
  { value: 'title', label: 'Title' },
  { value: 'createdAt', label: 'Created' },
  { value: 'updatedAt', label: 'Updated' },
];

/** The All Tasks sort menu's choices. Manual order is available for a single project. */
export const ALL_TASKS_SORT_OPTIONS: readonly SortOption[] = [
  { value: '', label: 'Manual' },
  { value: 'dueDate', label: 'Due Date' },
  { value: 'scheduledDate', label: 'Start date' },
  { value: 'priority', label: 'Priority' },
  { value: 'title', label: 'Title' },
  { value: 'createdAt', label: 'Created' },
  { value: 'updatedAt', label: 'Updated' },
];

/** A sort menu value as a sort field, or null for the default order. */
export function taskSortField(value: string): TaskSortField | null {
  return TASK_SORT_FIELDS.find((field) => field === value) ?? null;
}

const DUE_PRESETS: readonly DuePreset[] = [
  'today',
  'tomorrow',
  'next7',
  'this-week',
  'this-month',
  'next-month',
  'this-year',
  'after-today',
  'overdue',
  'none',
  'custom',
];
const DATE_RANGE_PRESETS: readonly DuePreset[] = [
  'today',
  'tomorrow',
  'next7',
  'this-week',
  'this-month',
  'next-month',
  'this-year',
];
const STATUSES: readonly TaskStatusFilter[] = ['all', 'active', 'completed'];
/** The API's limits on how many priorities, labels, and statuses one request may name. */
const MAX_PRIORITIES = 20;
const MAX_LABELS = 50;
const MAX_STATUSES = 50;
const MAX_PROJECTS = 100;
const MAX_PRIORITY_NAME = 50;

/**
 * Reads a query from the URL. Anything unknown or malformed is ignored rather than rejected, so a
 * hand-edited link still opens. The Sprint 3 `priority` and `labelId` params are read too.
 */
export function taskQueryFromParams(params: ParamMap): TaskQuery {
  const priorities = unique(
    [...split(params.get('priorities')), ...split(params.get('priority'))]
      .map((name) => name.toLowerCase())
      .filter((name) => name.length <= MAX_PRIORITY_NAME),
  ).slice(0, MAX_PRIORITIES);
  const labelIds = unique(
    [...split(params.get('labelIds')), ...split(params.get('labelId'))]
      .map(Number)
      .filter((id) => Number.isInteger(id) && id > 0),
  ).slice(0, MAX_LABELS);
  const statusIds = unique(
    split(params.get('statusIds'))
      .map(Number)
      .filter((id) => Number.isSafeInteger(id) && id > 0),
  ).slice(0, MAX_STATUSES);

  const dueFrom = isoDate(params.get('dueFrom'));
  const dueTo = isoDate(params.get('dueTo'));
  // A link with only a date range still means a custom range.
  const due = oneOf(params.get('due'), DUE_PRESETS) ?? (dueFrom || dueTo ? 'custom' : null);
  const status = oneOf(params.get('status'), STATUSES) ?? 'all';
  const recurring = params.get('recurring');
  const orderBy = oneOf(params.get('orderBy'), TASK_SORT_FIELDS);
  const projectId = positiveId(params.get('project'));
  // One project is its page (?project=); several are a filter (?projects=1,2).
  const projectIds = projectId
    ? []
    : unique(
        split(params.get('projects'))
          .map(Number)
          .filter((id) => Number.isSafeInteger(id) && id > 0),
      ).slice(0, MAX_PROJECTS);

  return {
    projectId: projectId ?? (projectIds.length === 1 ? projectIds[0] : null),
    projectIds: projectIds.length > 1 ? projectIds : [],
    priorities,
    labelIds,
    labelMatch: params.get('labelMatch') === 'all' ? 'all' : 'any',
    statusIds,
    // Overdue tasks are never completed, so the server refuses that pair; the status wins.
    due: due === 'overdue' && status === 'completed' ? null : due,
    dueFrom: due === 'custom' || DATE_RANGE_PRESETS.includes(due as DuePreset) ? dueFrom : null,
    dueTo: due === 'custom' ? dueTo : null,
    recurring: recurring === 'true' ? true : recurring === 'false' ? false : null,
    status,
    orderBy,
    orderDirection: orderBy && params.get('orderDirection') === 'desc' ? 'desc' : 'asc',
  };
}

/**
 * The URL params for a query. Defaults are null, which removes them when navigating with
 * queryParamsHandling 'merge', so a plain list keeps a plain URL. The Sprint 3 keys are always
 * removed because the new ones replace them.
 */
export function taskQueryToParams(query: TaskQuery): Params {
  const custom = query.due === 'custom';
  const hasStartDate = custom || DATE_RANGE_PRESETS.includes(query.due as DuePreset);
  return {
    project: query.projectId,
    projects: query.projectIds.length > 1 ? query.projectIds.join(',') : null,
    priorities: query.priorities.length ? query.priorities.join(',') : null,
    labelIds: query.labelIds.length ? query.labelIds.join(',') : null,
    statusIds: query.statusIds.length ? query.statusIds.join(',') : null,
    labelMatch: query.labelIds.length > 1 && query.labelMatch === 'all' ? 'all' : null,
    due: query.due,
    dueFrom: hasStartDate ? query.dueFrom : null,
    dueTo: custom ? query.dueTo : null,
    recurring: query.recurring === null ? null : String(query.recurring),
    status: query.status === 'all' ? null : query.status,
    orderBy: query.orderBy,
    orderDirection: query.orderBy && query.orderDirection === 'desc' ? 'desc' : null,
    priority: null,
    labelId: null,
  };
}

/** Applies a change, keeping the query one the server accepts. The newest choice wins. */
export function updateTaskQuery(query: TaskQuery, changes: Partial<TaskQuery>): TaskQuery {
  const next = { ...query, ...changes };
  if (changes.statusIds !== undefined) next.status = 'all';
  if (next.due === 'overdue' && next.status === 'completed') {
    if (changes.status === 'completed') next.due = null;
    else next.status = 'all';
  }
  if (next.due === null || !DATE_RANGE_PRESETS.includes(next.due)) {
    if (next.due !== 'custom') next.dueFrom = null;
  }
  if (next.due !== 'custom') {
    next.dueTo = null;
  }
  if (!next.orderBy) next.orderDirection = 'asc';
  return next;
}

/** How many filter groups are narrowing the list. Sorting is not a filter. */
export function activeFilterCount(query: TaskQuery): number {
  return [
    query.projectId !== null || query.projectIds.length > 0,
    query.priorities.length > 0,
    query.labelIds.length > 0,
    query.statusIds.length > 0 || query.status !== 'all',
    query.due !== null && (query.due !== 'custom' || !!query.dueFrom || !!query.dueTo),
    query.recurring !== null,
  ].filter(Boolean).length;
}

export function sameTaskQuery(left: TaskQuery, right: TaskQuery): boolean {
  return JSON.stringify(taskQueryToParams(left)) === JSON.stringify(taskQueryToParams(right));
}

/** A custom range whose start is after its end; the server would refuse it. */
export function hasInvalidRange(query: TaskQuery, today = localToday()): boolean {
  if (!query.dueFrom) return false;
  const endDate =
    query.due === 'custom' ? query.dueTo : (datePresetBounds(query.due, today)?.to ?? null);
  return !!endDate && query.dueFrom > endDate;
}

/** The GET /api/tasks filter for a query, with day presets resolved against `today`. */
export function toTaskListFilter(
  query: TaskQuery,
  today: string,
): Omit<TaskListFilter, 'projectId' | 'page'> {
  const filter: Omit<TaskListFilter, 'projectId' | 'page'> = {};
  if (query.projectIds.length) filter.projectIds = query.projectIds;
  if (query.priorities.length) filter.priorities = query.priorities;
  if (query.labelIds.length) {
    filter.labelIds = query.labelIds;
    if (query.labelIds.length > 1 && query.labelMatch === 'all') filter.labelMatch = 'all';
  }
  if (query.statusIds.length) filter.statusIds = query.statusIds;
  switch (query.due) {
    case 'today':
    case 'tomorrow':
    case 'next7':
    case 'this-week':
    case 'this-month':
    case 'next-month':
    case 'this-year': {
      const bounds = datePresetBounds(query.due, today);
      if (bounds && !hasInvalidRange(query, today)) {
        filter.dueFrom = query.dueFrom ?? bounds.from;
        filter.dueTo = bounds.to;
      }
      break;
    }
    case 'after-today':
      filter.dueFrom = addDays(today, 1);
      break;
    case 'overdue':
      filter.overdue = true;
      break;
    case 'none':
      filter.hasDueDate = false;
      break;
    case 'custom':
      if (!hasInvalidRange(query)) {
        if (query.dueFrom) filter.dueFrom = query.dueFrom;
        if (query.dueTo) filter.dueTo = query.dueTo;
      }
      break;
  }
  if (query.recurring !== null) filter.recurring = query.recurring;
  if (query.status !== 'all') filter.status = query.status;
  if (query.orderBy) {
    filter.orderBy = query.orderBy;
    filter.orderDirection = query.orderDirection;
  }
  return filter;
}

function datePresetBounds(
  due: DuePreset | null,
  today: string,
): { from: string; to: string } | null {
  const [year, month] = today.split('-').map(Number);
  const nextMonthStart = month === 12 ? `${year + 1}-01-01` : `${year}-${pad(month + 1)}-01`;
  switch (due) {
    case 'today':
      return { from: today, to: today };
    case 'tomorrow':
      return { from: addDays(today, 1), to: addDays(today, 1) };
    case 'next7':
      return { from: today, to: addDays(today, 6) };
    case 'this-week': {
      const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
      return { from: today, to: addDays(today, (7 - weekday) % 7) };
    }
    case 'this-month':
      return { from: today, to: addDays(nextMonthStart, -1) };
    case 'next-month': {
      const [nextYear, nextMonth] = nextMonthStart.split('-').map(Number);
      const followingMonthStart =
        nextMonth === 12 ? `${nextYear + 1}-01-01` : `${nextYear}-${pad(nextMonth + 1)}-01`;
      return { from: nextMonthStart, to: addDays(followingMonthStart, -1) };
    }
    case 'this-year':
      return { from: today, to: `${year}-12-31` };
    default:
      return null;
  }
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function localToday(): string {
  const today = new Date();
  return `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
}

type QueryPart = 'priorities' | 'labels' | 'due' | 'recurring' | 'status' | 'sort';

/** The query part each GET /api/tasks parameter comes from, for reading a 400's details. */
const PARAM_PARTS: Readonly<Record<string, QueryPart>> = {
  priority: 'priorities',
  priorities: 'priorities',
  priorityIds: 'priorities',
  labelId: 'labels',
  labelIds: 'labels',
  statusIds: 'status',
  labelMatch: 'labels',
  dueFrom: 'due',
  dueTo: 'due',
  hasDueDate: 'due',
  overdue: 'due',
  recurring: 'recurring',
  status: 'status',
  isDone: 'status',
  orderBy: 'sort',
  orderDirection: 'sort',
};

const PART_RESETS: Readonly<Record<QueryPart, Partial<TaskQuery>>> = {
  priorities: { priorities: [] },
  labels: { labelIds: [], labelMatch: 'any' },
  due: { due: null, dueFrom: null, dueTo: null },
  recurring: { recurring: null },
  status: { status: 'all', statusIds: [] },
  sort: { orderBy: null, orderDirection: 'asc' },
};

const PART_NAMES: Readonly<Record<QueryPart, string>> = {
  priorities: 'priority filter',
  labels: 'label filter',
  due: 'due date filter',
  recurring: 'repeat filter',
  status: 'status filter',
  sort: 'sort',
};

/**
 * The parameters a 400 from GET /api/tasks names in its details (validate-request.middleware),
 * or null when the error is not such a 400.
 */
export function rejectedTaskParams(error: unknown): string[] | null {
  if (!(error instanceof HttpErrorResponse) || error.status !== 400) return null;
  const body: unknown = error.error;
  const details =
    body && typeof body === 'object' && 'details' in body && Array.isArray(body.details)
      ? (body.details as unknown[])
      : [];
  return details.flatMap((detail) =>
    detail && typeof detail === 'object' && 'field' in detail && typeof detail.field === 'string'
      ? [detail.field]
      : [],
  );
}

/**
 * The query without the parts the server refused, and a sentence saying what was removed. When
 * the refused parameters are unknown, every filter goes but the sort stays.
 */
export function withoutRejectedParams(
  query: TaskQuery,
  params: readonly string[],
): { query: TaskQuery; message: string } {
  const parts = [...new Set(params.flatMap((param) => PARAM_PARTS[param] ?? []))];
  if (!parts.length) {
    const { orderBy, orderDirection } = query;
    return {
      query: { ...DEFAULT_TASK_QUERY, orderBy, orderDirection },
      message: "Your filters couldn't be applied, so they were cleared.",
    };
  }
  const next = parts.reduce<TaskQuery>(
    (current, part) => updateTaskQuery(current, PART_RESETS[part]),
    query,
  );
  const names = parts.map((part) => PART_NAMES[part]);
  const list =
    names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  const subject = list.charAt(0).toUpperCase() + list.slice(1);
  return {
    query: next,
    message: `${subject} couldn't be applied, so ${names.length === 1 ? 'it was' : 'they were'} removed.`,
  };
}

function split(value: string | null): string[] {
  return (value ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
}

function unique<T>(values: T[]): T[] {
  return [...new Set(values)];
}

function positiveId(value: string | null): number | null {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function oneOf<T extends string>(value: string | null, allowed: readonly T[]): T | null {
  return allowed.includes(value as T) ? (value as T) : null;
}

/** A real calendar date in YYYY-MM-DD form, or null. */
function isoDate(value: string | null): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? value : null;
}
