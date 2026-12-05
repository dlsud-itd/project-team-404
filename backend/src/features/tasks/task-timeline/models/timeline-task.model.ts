import type { TaskRecurrence } from '../../task-scheduling/utils/next-occurrence.util';
import type { TaskSpanSource } from '../utils/task-span.util';
import { getTaskSpan } from '../utils/task-span.util';
import type { OccurrenceSource } from '../utils/task-occurrences.util';
import {
  isRepeating,
  listOccurrences,
  nextOccurrence,
} from '../utils/task-occurrences.util';

export type TimelineTaskRecord = TaskSpanSource &
  OccurrenceSource & {
    id: number;
    title: string;
    createdAt: Date;
    updatedAt: Date;
    projectId: number | null;
    isDone: boolean;
    statusId?: number | null;
    project: { name: string; color: string | null } | null;
    priorityLevel: { name: string };
  };

export type TimelineTask = {
  id: number;
  title: string;
  createdAt: string;
  updatedAt: string;
  projectId: number | null;
  projectName: string | null;
  projectColor: string | null;
  start: string;
  end: string;
  isDone: boolean;
  /** The task's configured status, for the task actions menu. */
  statusId: number | null;
  isOverdue: boolean;
  priority: string;
  recurrence: TaskRecurrence;
  /** Weekdays (0–6) for weekly repeats; 1, 15, or 32 (last day) for monthly repeats. */
  recurrenceDays: number[];
  /** The date a repeating task is next due; null for one-off tasks. */
  nextOccurrence: string | null;
  /** Every repeat inside the window, YYYY-MM-DD; empty for one-off tasks. */
  occurrences: string[];
};

/** The window the bar is drawn in; repeats are only listed inside it. */
export type TimelineWindow = { from: string; to: string };

export function toTimelineTaskModel(
  task: TimelineTaskRecord,
  today: string,
  window?: TimelineWindow
): TimelineTask | null {
  const span = getTaskSpan(task);
  if (!span) return null;

  const repeating = isRepeating(task);
  const next = nextOccurrence(task);
  // Done repeats have already moved on to their next task, so they show only their own day.
  const occurrences =
    repeating && window && !task.isDone
      ? listOccurrences(task, window.from, window.to)
      : [];

  return {
    id: task.id,
    title: task.title,
    createdAt: task.createdAt.toISOString(),
    updatedAt: task.updatedAt.toISOString(),
    projectId: task.projectId,
    projectName: task.project?.name ?? null,
    projectColor: task.project?.color ?? null,
    start: span.start,
    end: span.end,
    isDone: task.isDone,
    statusId: task.statusId ?? null,
    isOverdue: !task.isDone && (next ?? span.end) < today,
    priority: task.priorityLevel.name.toLowerCase(),
    recurrence: repeating ? task.recurrence! : 'none',
    recurrenceDays: repeating ? (task.recurrenceDays ?? []) : [],
    nextOccurrence: next,
    occurrences,
  };
}
