import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import type { Project as ApiProject } from '../projects/shared/types/project.types';
import type { Task as ApiTask } from '../tasks/shared/types/task.types';
import type { Task as AppTask } from '../tasks/shared/types/task.types';
import type { TaskRecurrence } from '../tasks/task-scheduling/types/task-scheduling.types';

export type TaskStatus = 'current' | 'upcoming' | 'overdue' | 'done' | 'unscheduled';

export interface Project {
  id: number;
  name: string;
  color: string | null;
  icon?: string | null;
}

export interface Task {
  id: number;
  title: string;
  projectId: number | null;
  /** One of the user's priority levels; PrioritiesStore has its name, color and order. */
  priorityId: number;
  prioritySortOrder?: number;
  /** Local date, YYYY-MM-DD, or null when the task has no due date. */
  due: string | null;
  /** Local start date, YYYY-MM-DD. */
  scheduledDate?: string | null;
  done: boolean;
  isRecurring?: boolean;
  /** How often the task repeats; the streak badge needs it. */
  recurrence?: TaskRecurrence;
  /** Weekdays for weekly repeats or month-days for monthly repeats. */
  recurrenceDays?: number[];
  recurrenceEndDate?: string | null;
  /** Local date the task was completed, YYYY-MM-DD. */
  doneOn?: string;
}

export interface TaskFilter {
  projectId?: number;
  priorityId?: number;
  /** Local date, YYYY-MM-DD: only tasks due that day. Set by the calendar. */
  due?: string;
}

/** Formats a date as a local YYYY-MM-DD string. */
export function toDateKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function completionDate(completedAt: string | null): string | undefined {
  return completedAt ? toDateKey(new Date(completedAt)) : undefined;
}

function fromApiTask(task: ApiTask): Task {
  const recurrence = task.recurrence ?? 'none';
  return {
    id: task.taskId,
    title: task.title,
    projectId: task.projectId || null,
    priorityId: task.priorityId,
    ...(task.prioritySortOrder === undefined ? {} : { prioritySortOrder: task.prioritySortOrder }),
    due:
      task.dueDate ??
      (recurrence !== 'none' ? (task.scheduledDate ?? toDateKey(new Date())) : null),
    scheduledDate: task.scheduledDate,
    done: task.completedAt !== null,
    isRecurring: recurrence !== 'none',
    recurrence,
    recurrenceDays: task.recurrenceDays,
    recurrenceEndDate: task.recurrenceEndDate,
    doneOn: completionDate(task.completedAt),
  };
}

@Injectable()
export class DashboardStore {
  private readonly destroyRef = inject(DestroyRef);
  private readonly projectList = signal<Project[]>([]);
  private readonly taskList = signal<Task[]>([]);

  readonly projects = this.projectList.asReadonly();
  readonly tasks = this.taskList.asReadonly();
  readonly filter = signal<TaskFilter>({});
  readonly today = signal(toDateKey(new Date()));
  readonly loading = signal(false);
  readonly loaded = signal(false);
  readonly error = signal<string | null>(null);

  readonly openTasks = computed(() => this.taskList().filter((task) => !task.done));
  readonly doneToday = computed(
    () => this.taskList().filter((task) => task.done && task.doneOn === this.today()).length,
  );

  readonly byStatus = computed(() => {
    const groups: Record<TaskStatus, Task[]> = {
      current: [],
      upcoming: [],
      overdue: [],
      done: [],
      unscheduled: [],
    };
    for (const task of this.taskList()) groups[this.statusOf(task)].push(task);
    return groups;
  });

  readonly overdueCount = computed(
    () => this.openTasks().filter((task) => this.statusOf(task) === 'overdue').length,
  );

  readonly filteredTasks = computed(() => {
    const { projectId, priorityId, due } = this.filter();
    return this.taskList()
      .filter((task) => projectId === undefined || task.projectId === projectId)
      .filter((task) => priorityId === undefined || task.priorityId === priorityId)
      .filter((task) => due === undefined || task.due === due)
      .sort(
        (left, right) =>
          Number(left.done) - Number(right.done) ||
          (left.prioritySortOrder ?? left.priorityId) -
            (right.prioritySortOrder ?? right.priorityId) ||
          (left.due ?? '9999-12-31').localeCompare(right.due ?? '9999-12-31') ||
          left.id - right.id,
      );
  });

  /** Tasks by day for the calendar: on the due date, or the start date when there is none. */
  readonly tasksByDay = computed(() => {
    const days = new Map<string, Task[]>();
    for (const task of this.taskList()) {
      const start =
        task.due ?? task.scheduledDate ?? (task.isRecurring ? this.today() : null);
      // A one-off task placed by its start date keeps no due date, so it never reads as overdue.
      const due = task.due ?? (task.isRecurring ? start : null);
      if (start) days.set(start, [...(days.get(start) ?? []), { ...task, due }]);
    }
    return days;
  });

  /** Open tasks per project id. */
  readonly projectCounts = computed(() => {
    const counts = new Map<number, number>();
    for (const task of this.openTasks()) {
      if (task.projectId !== null) {
        counts.set(task.projectId, (counts.get(task.projectId) ?? 0) + 1);
      }
    }
    return counts;
  });

  constructor() {
    const timer = setInterval(() => {
      const current = toDateKey(new Date());
      if (this.today() !== current) this.today.set(current);
    }, 60_000);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }

  /** Open tasks per priority level id. */
  readonly priorityCounts = computed(() => {
    const counts = new Map<number, number>();
    for (const task of this.openTasks()) {
      counts.set(task.priorityId, (counts.get(task.priorityId) ?? 0) + 1);
    }
    return counts;
  });

  startLoading(): void {
    this.loading.set(true);
    this.error.set(null);
  }

  setData(projects: readonly ApiProject[], tasks: readonly ApiTask[]): void {
    this.projectList.set(
      projects
        .filter((project) => !project.isArchived)
        .map(({ projectId, name, color, icon }) => ({
          id: projectId,
          name,
          color,
          icon: icon ?? null,
        })),
    );
    this.setTasks(tasks);
    this.loading.set(false);
    this.loaded.set(true);
    this.error.set(null);
  }

  setTasks(tasks: readonly ApiTask[]): void {
    this.taskList.set(tasks.map(fromApiTask));
  }

  setAppTasks(tasks: readonly AppTask[]): void {
    this.taskList.set(
      tasks
        .filter((task) => !task.isArchived)
        .map((task) => ({
          id: task.taskId,
          title: task.title,
          projectId: task.projectId || null,
          priorityId: task.priorityId,
          ...(task.prioritySortOrder === undefined
            ? {}
            : { prioritySortOrder: task.prioritySortOrder }),
          due:
            task.dueDate ??
            (task.recurrence !== 'none' ? (task.scheduledDate ?? this.today()) : null),
          scheduledDate: task.scheduledDate,
          done: task.completedAt !== null,
          isRecurring: task.recurrence !== 'none',
          recurrence: task.recurrence,
          recurrenceDays: task.recurrenceDays,
          recurrenceEndDate: task.recurrenceEndDate,
          doneOn: completionDate(task.completedAt),
        })),
    );
    this.loading.set(false);
    this.loaded.set(true);
    this.error.set(null);
  }

  fail(message: string): void {
    this.loading.set(false);
    this.error.set(message);
  }

  upsertTask(task: ApiTask): void {
    const next = fromApiTask(task);
    this.taskList.update((tasks) =>
      tasks.some((item) => item.id === next.id)
        ? tasks.map((item) => (item.id === next.id ? next : item))
        : [...tasks, next],
    );
  }

  setTaskCompletion(taskId: number, completedAt: string | null): void {
    this.taskList.update((tasks) =>
      tasks.map((task) =>
        task.id === taskId
          ? {
              ...task,
              done: completedAt !== null,
              doneOn: completionDate(completedAt),
            }
          : task,
      ),
    );
  }

  /** Puts a task back where it was, e.g. when archiving it failed or was undone. */
  restoreTask(task: Task, index: number): void {
    this.taskList.update((tasks) => {
      if (tasks.some((item) => item.id === task.id)) return tasks;
      const next = [...tasks];
      next.splice(Math.min(Math.max(index, 0), next.length), 0, task);
      return next;
    });
  }

  removeTask(taskId: number): void {
    this.taskList.update((tasks) => tasks.filter((task) => task.id !== taskId));
  }

  statusOf(task: Task): TaskStatus {
    if (task.done) return 'done';
    if (!task.due) return 'unscheduled';
    if (task.due > this.today()) return 'upcoming';
    return task.due === this.today() ? 'current' : 'overdue';
  }

  projectById(id: number | null): Project | undefined {
    return this.projectList().find((project) => project.id === id);
  }
}
