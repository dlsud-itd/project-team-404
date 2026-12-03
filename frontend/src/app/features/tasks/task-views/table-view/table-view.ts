import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { ShowMore } from '../../../../shared/components/show-more/show-more';
import { SessionService } from '../../../auth/session/session.service';
import { ProjectsStore } from '../../../projects/shared/state/projects.store';
import { PrioritiesStore } from '../../../settings/state/priorities.store';
import { SettingsStore } from '../../../settings/state/settings.store';
import type { Task } from '../../shared/types/task.types';
import { TaskDateLabel } from '../../shared/components/task-date-label/task-date-label';
import { taskDueDate } from '../../shared/utils/task-due-date.util';
import { TaskPressDirective } from '../../shared/directives/task-press.directive';
import { availableOnLabel, occurrenceAvailableOn } from '../../shared/utils/occurrence-due.util';
import { TaskActionsService } from '../../task-actions/task-actions.service';
import type { TaskMenuOrigin } from '../../task-actions/task-actions.types';
import { taskActionTarget } from '../../task-actions/utils/task-action-target.util';
import { mapTaskError } from '../../task-crud/mappers/task-error.mapper';
import { TaskService } from '../../task-crud/services/task.service';
import { instantToDate, userTimeZone } from '../../task-scheduling/utils/date-format.util';
import { recurrenceSummary } from '../../task-scheduling/utils/recurrence-label.util';
import { StreakBadge } from '../../task-streaks/components/streak-badge/streak-badge';
import type { TableColumn, TableSort } from '../types/task-view.types';
import {
  TABLE_COLUMNS,
  columnAriaSort,
  nextTableSort,
  sortButtonLabel,
} from '../utils/table-columns.util';

/** One row's cells, worked out once per task rather than on every check. */
interface TableRow {
  task: Task;
  done: boolean;
  completionReadOnly: boolean;
  project: string;
  priority: string;
  priorityColor: string;
  checkboxColor: string;
  /** The due date; a repeating task is due on its occurrence day. */
  due: string | null;
  recurrence: string | null;
  status: 'Done' | 'Overdue' | 'To do';
  /** "Available on Nov 22" while a repeat can't be completed yet. */
  notDue: string | null;
}

/** Clicks on these inside a row do their own thing instead of opening the task. */
const INTERACTIVE = 'a, button, input, label, select, textarea, [tabindex]';

/**
 * The table view: tasks in the order the page loaded them, shown in configured batches. Sortable
 * headers ask the page for a new orderBy and orderDirection, so the server does the sorting and
 * the URL keeps it. Clicking a row (or its title, from the keyboard) opens the task.
 */
@Component({
  selector: 'app-table-view',
  imports: [RouterLink, StreakBadge, TaskDateLabel, TaskPressDirective, ShowMore],
  templateUrl: './table-view.html',
  styleUrl: './table-view.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TableView {
  readonly tasks = input.required<readonly Task[]>();
  readonly sort = input.required<TableSort>();
  readonly sortChange = output<TableSort>();

  private readonly tasksApi = inject(TaskService);
  private readonly priorities = inject(PrioritiesStore);
  private readonly projects = inject(ProjectsStore);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly actions = inject(TaskActionsService);
  private readonly settings = inject(SettingsStore);

  protected readonly columns = TABLE_COLUMNS;
  protected readonly busy = signal<ReadonlySet<number>>(new Set());
  protected readonly error = signal<string | null>(null);
  private readonly extraRows = signal(0);
  protected readonly rowLimit = this.settings.tableLimit;
  protected readonly today = computed(() =>
    instantToDate(new Date().toISOString(), userTimeZone(this.session.currentUser()?.timezone)),
  );
  protected readonly rows = computed<TableRow[]>(() => {
    const today = this.today();
    return this.tasks()
      .slice(0, this.rowLimit() + this.extraRows())
      .map((task) => {
        const done = task.completedAt !== null;
        const due = taskDueDate(task);
        const availableOn = occurrenceAvailableOn(
          { isRecurring: task.isRecurring, done, occurrence: task.dueDate ?? task.scheduledDate },
          today,
        );
        return {
          task,
          done,
          completionReadOnly:
            done &&
            instantToDate(task.completedAt!, userTimeZone(this.session.currentUser()?.timezone)) !==
              today,
          project: this.projects.byId(task.projectId)?.name ?? 'Inbox',
          priority: this.priorities.nameOf(task.priorityId),
          priorityColor: this.priorities.checkboxColorOf(task.priorityId),
          checkboxColor: this.priorities.checkboxColorOf(task.priorityId),
          recurrence: recurrenceSummary(
            task.recurrence,
            task.recurrenceDays,
            task.recurrenceEndDate,
            undefined,
            task.recurrenceInterval ?? 1,
          ),
          due,
          status: done ? 'Done' : due && due < today ? 'Overdue' : 'To do',
          notDue: availableOn ? availableOnLabel(availableOn) : null,
        };
      });
  });
  protected readonly shown = computed(() => this.rows().length);

  constructor() {
    effect(() => {
      this.tasks();
      untracked(() => this.extraRows.set(0));
    });
  }

  protected showMore(): void {
    this.extraRows.update((count) => count + this.rowLimit());
  }

  protected ariaSort(column: TableColumn) {
    return columnAriaSort(column, this.sort());
  }

  protected sortLabel(column: TableColumn): string {
    return sortButtonLabel(column, this.sort());
  }

  protected sortBy(column: TableColumn): void {
    if (column.sortField) this.sortChange.emit(nextTableSort(this.sort(), column.sortField));
  }

  protected editLink(task: Task): (string | number)[] {
    return ['/projects', task.projectId, 'tasks', task.taskId, 'edit'];
  }

  /** A click anywhere on the row opens the task, unless it was on a control in the row. */
  protected openRow(event: MouseEvent, task: Task): void {
    const control = (event.target as Element | null)?.closest(INTERACTIVE);
    // Only controls inside the row count; the scrolling region around the table is focusable too.
    if (control && (event.currentTarget as Element).contains(control)) return;
    // Selecting text in a cell shouldn't open the task.
    if (window.getSelection()?.toString()) return;
    void this.router.navigate(this.editLink(task));
  }

  protected openMenu(task: Task, origin: TaskMenuOrigin): void {
    this.actions.openMenu(taskActionTarget(task), origin);
  }

  /** Holding a row moves the task to the default In progress status. */
  protected start(task: Task): void {
    if (task.status?.category === 'in_progress') return;
    this.actions.setDefaultStatus(taskActionTarget(task), 'in_progress');
  }

  protected isBusy(task: Task): boolean {
    return this.busy().has(task.taskId);
  }

  protected toggleCompleted(row: TableRow, checkbox: HTMLInputElement): void {
    const { task } = row;
    // The box ticks itself on click; it should only change once the save succeeds.
    const restore = () => (checkbox.checked = row.done);
    if (this.isBusy(task) || row.completionReadOnly || (!row.done && row.notDue)) {
      restore();
      return;
    }
    const completedAt = row.done ? null : new Date().toISOString();
    this.setBusy(task.taskId, true);
    this.error.set(null);
    // TaskService patches TasksStore, so the page's tasks, and these rows, update on success.
    this.tasksApi
      .update(task.taskId, { completedAt })
      .pipe(
        finalize(() => this.setBusy(task.taskId, false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        error: (error: unknown) => {
          restore();
          this.error.set(mapTaskError(error).message);
        },
      });
  }

  private setBusy(taskId: number, busy: boolean): void {
    this.busy.update((ids) => {
      const next = new Set(ids);
      if (busy) next.add(taskId);
      else next.delete(taskId);
      return next;
    });
  }
}
