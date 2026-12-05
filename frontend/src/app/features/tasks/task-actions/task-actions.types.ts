import type { ArchiveHooks } from '../../archive/services/archive-undo.service';
import type { TaskRecurrence } from '../task-scheduling/types/task-scheduling.types';

/** What the task actions need to know about a task, whichever view it is shown in. */
export interface TaskActionTarget {
  taskId: number;
  /** null for a task outside any project (the Inbox on some screens). */
  projectId: number | null;
  title: string;
  statusId: number | null;
  isDone: boolean;
  isRecurring: boolean;
  /** How the task repeats, when the view knows it; picks how Postpone's date is written. */
  recurrence?: TaskRecurrence;
  /** The task's priority level, when the view knows it. */
  priorityId?: number | null;
  /** The task's end date (YYYY-MM-DD), when the view knows it; marked in Reschedule's calendar. */
  dueDate?: string | null;
  /** The task's label ids, or null when the view doesn't have them (the menu fetches them). */
  labelIds?: readonly number[] | null;
}

/** Callbacks a view passes in so its own list follows an action. */
export interface TaskActionHooks {
  /** Takes the task out of (and puts it back into) the view while it is archived. */
  archive?: ArchiveHooks;
  /** Runs after a status, project, date or edit change was saved. */
  changed?: () => void;
  /** Saves a status change the view's own way instead (the board keeps its saving state). */
  overrideStatus?: (statusId: number) => void;
  /** Archives the view's own way instead (the board takes the card off its columns). */
  overrideArchive?: () => void;
}

/** Where the menu opens: at a pointer position, or next to an element such as the "..." button. */
export type TaskMenuOrigin = { x: number; y: number } | HTMLElement;

export type RescheduleChoice = 'today' | 'tomorrow' | 'next-week' | 'postpone';
