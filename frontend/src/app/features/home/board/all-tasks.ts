import { ProjectIcon } from '../../projects/shared/components/project-icon/project-icon';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  model,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, type ValidatorFn, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { TasksStore } from '../../tasks/shared/state/tasks.store';
import { NewTaskDialog } from '../../tasks/task-crud/components/new-task-dialog/new-task-dialog';
import { ViewAllLink } from '../../../shared/components/view-all-link/view-all-link';
import { PrioritiesStore } from '../../settings/state/priorities.store';
import { SettingsStore } from '../../settings/state/settings.store';
import { DashboardStore, type Task } from '../dashboard.store';
import { DashboardWidgetsStore } from '../dashboard-widgets.store';
import { CollapseToggle } from '../../../shared/components/collapse-toggle/collapse-toggle';
import { mapTaskError } from '../../tasks/task-crud/mappers/task-error.mapper';
import { TaskService } from '../../tasks/task-crud/services/task.service';
import { StreakBadge } from '../../tasks/task-streaks/components/streak-badge/streak-badge';
import { TaskDateLabel } from '../../tasks/shared/components/task-date-label/task-date-label';
import { TaskPressDirective } from '../../tasks/shared/directives/task-press.directive';
import { TaskActionsService } from '../../tasks/task-actions/task-actions.service';
import type {
  TaskActionHooks,
  TaskActionTarget,
  TaskMenuOrigin,
} from '../../tasks/task-actions/task-actions.types';
import type { ArchiveHooks } from '../../archive/services/archive-undo.service';
import {
  availableOnLabel,
  occurrenceAvailableOn,
} from '../../tasks/shared/utils/occurrence-due.util';

/** Like Validators.required, but a title of only spaces counts as empty too. */
const notBlank: ValidatorFn = ({ value }) =>
  typeof value === 'string' && !value.trim() ? { required: true } : null;

@Component({
  selector: 'app-all-tasks',
  imports: [
    ProjectIcon,
    ReactiveFormsModule,
    NewTaskDialog,
    ViewAllLink,
    StreakBadge,
    TaskDateLabel,
    TaskPressDirective,
    CollapseToggle,
  ],
  templateUrl: './all-tasks.html',
  styleUrl: './all-tasks.scss',
  host: {
    '[class.collapsed]': "widgets.isCollapsed('all-tasks')",
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AllTasks {
  protected readonly store = inject(DashboardStore);
  protected readonly priorities = inject(PrioritiesStore);
  protected readonly widgets = inject(DashboardWidgetsStore);
  private readonly settings = inject(SettingsStore);
  /** The filtered tasks, capped at the user's "tasks per dashboard widget" setting. */
  protected readonly visibleTasks = computed(() =>
    this.store.filteredTasks().slice(0, this.settings.taskLimit()),
  );
  protected readonly actionError = signal<string | null>(null);
  protected readonly submitting = signal(false);
  protected readonly busyTasks = signal<ReadonlySet<number>>(new Set());
  private readonly tasksApi = inject(TaskService);
  private readonly taskPopups = inject(TasksStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly taskActions = inject(TaskActionsService);

  /** Whether the new-task form is open; the page's "+ New Task" button also sets it. */
  readonly composing = model(false);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    title: ['', [notBlank, Validators.maxLength(200)]],
    projectId: [''],
    priorityId: [this.priorities.defaultLevel().id],
    due: [this.store.today(), Validators.required],
  });

  /** The day picked on the calendar, if any. */
  private readonly dueFilter = computed(() => this.store.filter().due);

  protected readonly heading = computed(() => {
    const due = this.dueFilter();
    return due ? `Due ${this.shortDate(due)}` : 'All Tasks';
  });

  constructor() {
    // Opening the form, or picking a day while it is open, starts the due date on that day.
    // The user's levels may load after the page opens; follow their default until one is picked.
    effect(() => {
      const fallback = this.priorities.defaultLevel().id;
      const priority = this.form.controls.priorityId;
      if (priority.pristine) priority.setValue(fallback);
    });
    effect(() => {
      const due = this.dueFilter();
      if (!this.composing()) {
        this.taskPopups.creating.set(null);
        return;
      }
      untracked(() => {
        const dueDate = due ?? this.store.today();
        this.form.controls.due.setValue(dueDate);
        this.taskPopups.creating.set({ projectId: null, dueDate });
      });
    });
  }

  protected create(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { title, projectId, priorityId, due } = this.form.getRawValue();
    this.actionError.set(null);
    this.submitting.set(true);
    this.tasksApi
      .create({
        ...(projectId ? { projectId: Number(projectId) } : {}),
        priorityId,
        title: title.trim(),
        description: null,
        dueDate: due || null,
        recurrence: 'none',
        recurrenceDays: [],
        recurrenceEndDate: null,
      })
      .pipe(
        finalize(() => this.submitting.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (task) => {
          this.store.upsertTask(task);
          this.form.reset({
            title: '',
            projectId,
            priorityId: this.priorities.defaultLevel().id,
            due: this.store.today(),
          });
          this.composing.set(false);
        },
        error: (error: unknown) => this.actionError.set(mapTaskError(error).message),
      });
  }

  protected isBusy(task: Task): boolean {
    return this.busyTasks().has(task.id);
  }

  /** "Available on Nov 22" for a repeat that isn't due yet, otherwise null. */
  protected notDueLabel(task: Task): string | null {
    const day = occurrenceAvailableOn(
      { isRecurring: task.isRecurring, done: task.done, occurrence: task.due },
      this.store.today(),
    );
    return day ? availableOnLabel(day) : null;
  }

  protected toggleTask(task: Task): void {
    if (this.isBusy(task) || this.notDueLabel(task)) return;
    const completedAt = task.done ? null : new Date().toISOString();
    this.setBusy(task.id, true);
    this.actionError.set(null);
    this.tasksApi
      .update(task.id, { completedAt })
      .pipe(
        finalize(() => this.setBusy(task.id, false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => this.store.setTaskCompletion(task.id, completedAt),
        error: (error: unknown) => this.actionError.set(mapTaskError(error).message),
      });
  }

  /** The shared task actions menu (Edit, Change status, Move to, Reschedule, Archive). */
  protected openTaskMenu(task: Task, origin: TaskMenuOrigin): void {
    if (this.isBusy(task)) return;
    this.actionError.set(null);
    this.taskActions.openMenu(this.actionTarget(task), origin, this.actionHooks(task));
  }

  /** Holding a task moves it to the default In progress status. */
  protected startTask(task: Task): void {
    if (this.isBusy(task)) return;
    this.taskActions.setDefaultStatus(
      this.actionTarget(task),
      'in_progress',
      this.actionHooks(task),
    );
  }

  private actionTarget(task: Task): TaskActionTarget {
    return {
      taskId: task.id,
      projectId: task.projectId,
      title: task.title,
      // Dashboard tasks don't carry their status; the menu just shows no current status.
      statusId: null,
      isDone: task.done,
      isRecurring: !!task.isRecurring,
      recurrence: task.recurrence ?? 'none',
      priorityId: task.priorityId,
    };
  }

  /** After a change, the task is fetched again so the dashboard shows its new state. */
  private actionHooks(task: Task): TaskActionHooks {
    return {
      archive: this.archiveHooks(task.id),
      changed: () =>
        this.tasksApi
          .get(task.id)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({ next: (updated) => this.store.upsertTask(updated), error: () => undefined }),
    };
  }

  /** Archive takes the task off the dashboard at once and puts it back on failure or Undo. */
  protected readonly archiveHooks = (taskId: number): ArchiveHooks => {
    const index = this.store.tasks().findIndex((task) => task.id === taskId);
    const task = this.store.tasks()[index];
    return {
      apply: () => this.store.removeTask(taskId),
      rollback: () => {
        if (task) this.store.restoreTask(task, index);
      },
    };
  };

  protected shortDate(key: string | null): string {
    if (!key) return 'No due date';
    return new Date(`${key}T00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  private setBusy(taskId: number, busy: boolean): void {
    this.busyTasks.update((tasks) => {
      const next = new Set(tasks);
      if (busy) next.add(taskId);
      else next.delete(taskId);
      return next;
    });
  }
}
