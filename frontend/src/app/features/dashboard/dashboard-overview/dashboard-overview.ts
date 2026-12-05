import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  type OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { SessionService } from '../../auth/session/session.service';
import { ProjectService } from '../../projects/project-crud/services/project.service';
import { ProjectIcon } from '../../projects/shared/components/project-icon/project-icon';
import { ProjectsStore } from '../../projects/shared/state/projects.store';
import { PrioritiesStore } from '../../settings/state/priorities.store';
import type { ArchiveHooks } from '../../archive/services/archive-undo.service';
import { TaskPressDirective } from '../../tasks/shared/directives/task-press.directive';
import { CompletionSaver } from '../../tasks/shared/services/completion-saver';
import { TasksStore } from '../../tasks/shared/state/tasks.store';
import { NewTaskDialog } from '../../tasks/task-crud/components/new-task-dialog/new-task-dialog';
import type { Task } from '../../tasks/shared/types/task.types';
import { TaskActionsService } from '../../tasks/task-actions/task-actions.service';
import type { TaskMenuOrigin } from '../../tasks/task-actions/task-actions.types';
import { taskActionTarget } from '../../tasks/task-actions/utils/task-action-target.util';
import { mapTaskError } from '../../tasks/task-crud/mappers/task-error.mapper';
import { TaskService } from '../../tasks/task-crud/services/task.service';
import { instantToDate, userTimeZone } from '../../tasks/task-scheduling/utils/date-format.util';
import { DASHBOARD_NOW } from '../shared/services/dashboard.service';

type LoadState = 'loading' | 'ready' | 'error';
export type SectionKey = 'today' | 'overdue' | 'ongoing' | 'upcoming' | 'completed';

interface Section {
  key: SectionKey;
  title: string;
  hint: string;
  empty: string;
  emptyHint: string;
  tasks: Task[];
}

/** Rows every card shows; "View more" opens the rest in the task list, filtered to the card. */
const PREVIEW_ROWS = 3;
/** How far back the Completed card looks. */
const COMPLETED_DAYS = 7;
/** How far ahead the Upcoming card looks. */
const UPCOMING_DAYS = 14;

/** Days from `from` to `to`, both YYYY-MM-DD; negative when `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  const toUtc = (key: string) => {
    const [y, m, d] = key.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toUtc(to) - toUtc(from)) / 86_400_000);
}

/** The day a task is due: its end date, or for a repeating task without one, its start date. */
export function taskDay(task: Task): string | null {
  return task.dueDate ?? (task.isRecurring ? task.scheduledDate : null);
}

function shortDate(key: string, options: Intl.DateTimeFormatOptions): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', options);
}

/** "Today", "Tomorrow", "Fri", "Dec 18": a due date as people say it. */
export function relativeDay(key: string, today: string): string {
  const diff = daysBetween(today, key);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  if (diff > 1 && diff < 7) return shortDate(key, { weekday: 'long' });
  const sameYear = key.slice(0, 4) === today.slice(0, 4);
  return shortDate(key, {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}

/**
 * /dashboard: the signed-in user's tasks sorted into Today, Overdue, Ongoing, Upcoming and
 * Completed, with a count strip on top that jumps to each card.
 */
@Component({
  selector: 'app-dashboard-overview',
  imports: [RouterLink, ProjectIcon, TaskPressDirective, NewTaskDialog],
  templateUrl: './dashboard-overview.html',
  styleUrl: './dashboard-overview.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardOverview implements OnInit {
  private readonly taskService = inject(TaskService);
  private readonly completion = inject(CompletionSaver);
  /** Ticks waiting to be saved: the row shows them, but stays in its card until they are. */
  private readonly ticks = signal<ReadonlyMap<number, boolean>>(new Map());
  private readonly taskActions = inject(TaskActionsService);
  protected readonly tasksStore = inject(TasksStore);
  private readonly projectService = inject(ProjectService);
  private readonly projects = inject(ProjectsStore);
  private readonly priorities = inject(PrioritiesStore);
  private readonly session = inject(SessionService);
  private readonly now = inject(DASHBOARD_NOW);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly cardOrder: readonly SectionKey[] = [
    'today',
    'overdue',
    'ongoing',
    'upcoming',
    'completed',
  ];
  protected readonly loadState = signal<LoadState>('loading');
  protected readonly error = signal<string | null>(null);
  private readonly tasks = signal<Task[]>([]);
  private readonly loadedAt = signal(new Date());
  /** Tasks with a completion request in flight. */
  protected readonly saving = signal<ReadonlySet<number>>(new Set());

  private readonly timeZone = computed(() => userTimeZone(this.session.currentUser()?.timezone));
  protected readonly today = computed(() =>
    instantToDate(this.loadedAt().toISOString(), this.timeZone()),
  );
  protected readonly todayLabel = computed(() =>
    shortDate(this.today(), { weekday: 'long', month: 'long', day: 'numeric' }),
  );
  protected readonly greeting = computed(() => {
    const hour = this.loadedAt().getHours();
    const name = this.session.currentUser()?.username;
    const part = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    return name ? `${part}, ${name}` : part;
  });

  private readonly active = computed(() => this.tasks().filter((task) => !task.isArchived));

  protected readonly sections = computed<Record<SectionKey, Section>>(() => {
    const today = this.today();
    const open = this.active().filter((task) => task.completedAt === null);
    const byDay = (a: Task, b: Task) =>
      (taskDay(a) ?? '9999').localeCompare(taskDay(b) ?? '9999') || this.byPriority(a, b);

    const ongoing = open.filter((task) => task.status?.category === 'in_progress').sort(byDay);
    const notStarted = open.filter((task) => task.status?.category !== 'in_progress');
    const overdue = notStarted
      .filter((task) => {
        const day = taskDay(task);
        return day !== null && day < today;
      })
      .sort(byDay);
    const dueToday = notStarted.filter((task) => taskDay(task) === today).sort(this.byPriority);
    const upcoming = notStarted
      .filter((task) => {
        const day = taskDay(task);
        return day !== null && day > today && daysBetween(today, day) <= UPCOMING_DAYS;
      })
      .sort(byDay);
    const completed = this.active()
      .filter((task) => {
        if (!task.completedAt) return false;
        return daysBetween(this.completedDay(task), today) < COMPLETED_DAYS;
      })
      .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''));

    return {
      today: {
        key: 'today',
        title: 'Today',
        hint: 'Due today',
        empty: 'Nothing due today',
        emptyHint: 'Enjoy the breathing room.',
        tasks: dueToday,
      },
      overdue: {
        key: 'overdue',
        title: 'Overdue',
        hint: 'Past their due date',
        empty: "You're all caught up",
        emptyHint: 'No late tasks.',
        tasks: overdue,
      },
      ongoing: {
        key: 'ongoing',
        title: 'Ongoing',
        hint: 'In progress',
        empty: 'Nothing in progress',
        emptyHint: 'Tasks you start show up here.',
        tasks: ongoing,
      },
      upcoming: {
        key: 'upcoming',
        title: 'Upcoming',
        hint: `Next ${UPCOMING_DAYS} days`,
        empty: 'Nothing coming up',
        emptyHint: `No tasks due in the next ${UPCOMING_DAYS} days.`,
        tasks: upcoming,
      },
      completed: {
        key: 'completed',
        title: 'Completed',
        hint: `Last ${COMPLETED_DAYS} days`,
        empty: 'Nothing completed yet',
        emptyHint: 'Finished tasks show up here.',
        tasks: completed,
      },
    };
  });

  ngOnInit(): void {
    if (!this.projects.loaded() && !this.projects.loading()) {
      this.projectService
        .refresh()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({ error: () => {} });
    }
    this.taskService.completions
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ taskId, completedAt, statusId, status }) =>
        this.patch(taskId, {
          completedAt,
          ...(statusId === undefined ? {} : { statusId }),
          ...(status === undefined ? {} : { status }),
        }),
      );
    this.load();
  }

  protected load(): void {
    this.loadState.set('loading');
    this.error.set(null);
    this.loadedAt.set(this.now());
    this.taskService
      .listAll({ status: 'all' })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (tasks) => {
          this.tasks.set(tasks);
          this.loadState.set('ready');
        },
        error: (error: unknown) => {
          this.error.set(mapTaskError(error).message);
          this.loadState.set('error');
        },
      });
  }

  protected visible(section: Section): Task[] {
    return section.tasks.slice(0, PREVIEW_ROWS);
  }

  protected hiddenCount(section: Section): number {
    return Math.max(section.tasks.length - PREVIEW_ROWS, 0);
  }

  /** The task list filtered to what a card shows, for its "View more" link. */
  protected moreQuery(section: Section): Record<string, string> {
    switch (section.key) {
      case 'today':
        return { tab: 'today', due: 'today' };
      case 'overdue':
        return { tab: 'overdue', due: 'overdue' };
      case 'upcoming':
        return { tab: 'upcoming', taskView: 'list', due: 'after-today' };
      case 'completed':
        return { tab: 'completed', taskView: 'list' };
      case 'ongoing': {
        // The in-progress statuses the card's tasks are in.
        const ids = [
          ...new Set(section.tasks.map((task) => task.statusId).filter((id) => id != null)),
        ];
        return ids.length ? { tab: 'tasks', statusIds: ids.join(',') } : { tab: 'tasks' };
      }
    }
  }

  /** Whether the row shows ticked: a tick waiting to be saved wins over the saved state. */
  protected isChecked(task: Task): boolean {
    return this.ticks().get(task.taskId) ?? task.completedAt !== null;
  }

  /**
   * Ticks a task off, or back on. The box changes at once but the row stays where it is; once the
   * user has settled (see CompletionSaver), the row moves to its card and the change is saved. It
   * moves back if saving fails.
   */
  protected toggleDone(task: Task): void {
    if (this.saving().has(task.taskId)) return;
    const done = !this.isChecked(task);
    // The rows keep the saved state until the save goes out, so this is the state to go back to.
    const original = task.completedAt;
    this.setTick(task.taskId, done);
    this.completion.set(task.taskId, done, !done, {
      sending: () => {
        this.setTick(task.taskId, null);
        this.patch(task.taskId, { completedAt: done ? new Date().toISOString() : null });
        this.saving.update((ids) => new Set(ids).add(task.taskId));
      },
      cancelled: () => this.setTick(task.taskId, null),
      failed: () => this.patch(task.taskId, { completedAt: original }),
      finished: () => this.doneSaving(task.taskId),
    });
  }

  private setTick(taskId: number, done: boolean | null): void {
    this.ticks.update((ticks) => {
      const next = new Map(ticks);
      if (done === null) next.delete(taskId);
      else next.set(taskId, done);
      return next;
    });
  }

  /** Right-click (or long-press) opens the same task actions menu as the Tasks page. */
  protected openTaskMenu(task: Task, origin: TaskMenuOrigin): void {
    if (this.saving().has(task.taskId)) return;
    this.taskActions.openMenu(taskActionTarget(task), origin, {
      archive: this.archiveHooks(task),
      changed: () => this.refresh(),
    });
  }

  /** Archive takes the row out at once and puts it back on failure or Undo. */
  private archiveHooks(task: Task): ArchiveHooks {
    return {
      apply: () =>
        this.tasks.update((tasks) => tasks.filter((item) => item.taskId !== task.taskId)),
      rollback: () =>
        this.tasks.update((tasks) =>
          tasks.some((item) => item.taskId === task.taskId) ? tasks : [...tasks, task],
        ),
    };
  }

  /** Opens the new-task popup over the Dashboard, in the default project from Settings. */
  protected addTask(): void {
    this.tasksStore.creating.set({ projectId: null });
  }

  /** Reloads the tasks after a change (an added task, or one from the menu), without the skeleton. */
  protected refresh(): void {
    this.taskService
      .listAll({ status: 'all' })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (tasks) => this.tasks.set(tasks), error: () => {} });
  }

  protected project(task: Task) {
    return this.projects.projects().find((project) => project.projectId === task.projectId);
  }

  protected projectName(task: Task): string {
    const project = this.project(task);
    if (!project) return 'Inbox';
    return project.isInbox ? 'Inbox' : project.name;
  }

  protected priorityColor(task: Task): string | null {
    return this.priorities.byId(task.priorityId)?.color ?? null;
  }

  protected priorityTooltip(task: Task): string {
    return `Priority: ${this.priorities.nameOf(task.priorityId)}`;
  }

  /** The date text a row shows, worded for its card. */
  protected dateLabel(task: Task, key: SectionKey): string | null {
    const today = this.today();
    if (key === 'completed') {
      const day = this.completedDay(task);
      const when = relativeDay(day, today);
      return when === 'Today' || when === 'Yesterday'
        ? `Done ${when.toLowerCase()}`
        : `Done ${when}`;
    }
    const day = taskDay(task);
    if (!day) return null;
    if (key === 'overdue') {
      const late = daysBetween(day, today);
      return late === 1 ? '1 day late' : `${late} days late`;
    }
    if (key === 'today') return null;
    return relativeDay(day, today);
  }

  /** Upcoming rows are grouped under a day heading; true for the first row of each day. */
  protected startsDay(section: Section, index: number): boolean {
    if (section.key !== 'upcoming') return false;
    const rows = this.visible(section);
    return index === 0 || taskDay(rows[index]) !== taskDay(rows[index - 1]);
  }

  protected dayHeading(task: Task): string {
    const day = taskDay(task);
    if (!day) return '';
    const relative = relativeDay(day, this.today());
    const date = shortDate(day, { month: 'short', day: 'numeric' });
    return relative === date
      ? shortDate(day, { weekday: 'long', month: 'short', day: 'numeric' })
      : `${relative} · ${date}`;
  }

  protected isOngoing(task: Task): boolean {
    return task.completedAt === null && task.status?.category === 'in_progress';
  }

  private readonly byPriority = (a: Task, b: Task): number =>
    (a.prioritySortOrder ?? this.priorities.byId(a.priorityId)?.sortOrder ?? 99) -
      (b.prioritySortOrder ?? this.priorities.byId(b.priorityId)?.sortOrder ?? 99) ||
    a.taskId - b.taskId;

  private completedDay(task: Task): string {
    return instantToDate(task.completedAt ?? new Date().toISOString(), this.timeZone());
  }

  private patch(taskId: number, changes: Partial<Task>): void {
    this.tasks.update((tasks) =>
      tasks.map((task) => (task.taskId === taskId ? { ...task, ...changes } : task)),
    );
  }

  private doneSaving(taskId: number): void {
    this.saving.update((ids) => {
      const next = new Set(ids);
      next.delete(taskId);
      return next;
    });
  }
}
