import { CdkMenu, CdkMenuItemCheckbox, CdkMenuItemRadio, CdkMenuTrigger } from '@angular/cdk/menu';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';

import { ShowMore } from '../../../../shared/components/show-more/show-more';
import { SessionService } from '../../../auth/session/session.service';
import { ProjectsStore } from '../../../projects/shared/state/projects.store';
import { PrioritiesStore } from '../../../settings/state/priorities.store';
import { SettingsStore } from '../../../settings/state/settings.store';
import { StatusesStore } from '../../../settings/state/statuses.store';
import { statusColor } from '../../../settings/types/settings.types';
import { TasksStore } from '../../shared/state/tasks.store';
import type { Task } from '../../shared/types/task.types';
import { TaskDateLabel } from '../../shared/components/task-date-label/task-date-label';
import { taskDueDate } from '../../shared/utils/task-due-date.util';
import { TaskPressDirective } from '../../shared/directives/task-press.directive';
import { availableOnLabel, occurrenceAvailableOn } from '../../shared/utils/occurrence-due.util';
import { TaskActionsService } from '../../task-actions/task-actions.service';
import type { TaskMenuOrigin } from '../../task-actions/task-actions.types';
import { taskActionTarget } from '../../task-actions/utils/task-action-target.util';
import { mapTaskError } from '../../task-crud/mappers/task-error.mapper';
import { instantToDate, userTimeZone } from '../../task-scheduling/utils/date-format.util';
import { recurrenceSummary } from '../../task-scheduling/utils/recurrence-label.util';
import type { TableColumn, TableColumnKey, TableSort } from '../types/task-view.types';
import {
  FIXED_TABLE_COLUMNS,
  TABLE_COLUMNS,
  columnAriaSort,
  loadTableColumns,
  nextTableSort,
  saveTableColumns,
  sortButtonLabel,
} from '../utils/table-columns.util';
import { CompletionSaver } from '../../shared/services/completion-saver';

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
  /** The configured status's name and color, or the fallback above. */
  statusName: string;
  statusColor: string | null;
  /** "Available on Nov 22" while a repeat can't be completed yet. */
  notDue: string | null;
}

/**
 * The table view: tasks in the order the page loaded them, shown in configured batches. Sortable
 * headers ask the page for a new orderBy and orderDirection, so the server does the sorting and
 * the URL keeps it. A task opens from its "..." menu. The user picks which columns show, and
 * changes a task's status from its Status cell.
 */
@Component({
  selector: 'app-table-view',
  imports: [
    TaskDateLabel,
    TaskPressDirective,
    ShowMore,
    CdkMenu,
    CdkMenuTrigger,
    CdkMenuItemCheckbox,
    CdkMenuItemRadio,
  ],
  templateUrl: './table-view.html',
  styleUrl: './table-view.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TableView {
  readonly tasks = input.required<readonly Task[]>();
  readonly sort = input.required<TableSort>();
  readonly sortChange = output<TableSort>();

  private readonly priorities = inject(PrioritiesStore);
  private readonly projects = inject(ProjectsStore);
  private readonly session = inject(SessionService);
  private readonly completion = inject(CompletionSaver);
  private readonly actions = inject(TaskActionsService);
  private readonly settings = inject(SettingsStore);
  private readonly statusesStore = inject(StatusesStore);
  private readonly tasksStore = inject(TasksStore);

  /** Every column, for the Columns menu. */
  protected readonly allColumns = TABLE_COLUMNS;
  protected readonly visible = signal(loadTableColumns());
  protected readonly columns = computed(() =>
    TABLE_COLUMNS.filter((column) => this.visible().has(column.key)),
  );
  protected readonly statuses = this.statusesStore.statuses;
  protected readonly statusColorOf = statusColor;
  protected readonly statusesFailed = signal(false);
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
        const status = done ? 'Done' : due && due < today ? 'Overdue' : 'To do';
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
          status,
          statusName: task.status?.name ?? status,
          statusColor: statusColor(task.status ?? { category: done ? 'complete' : 'todo' }),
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

  protected shows(key: TableColumnKey): boolean {
    return this.visible().has(key);
  }

  protected isFixed(key: TableColumnKey): boolean {
    return FIXED_TABLE_COLUMNS.includes(key);
  }

  protected toggleColumn(key: TableColumnKey): void {
    if (this.isFixed(key)) return;
    const next = new Set(this.visible());
    if (next.has(key)) next.delete(key);
    else next.add(key);
    this.visible.set(next);
    saveTableColumns(next);
  }

  /** The statuses load the first time a Status menu opens. */
  protected loadStatuses(): void {
    this.statusesFailed.set(false);
    this.statusesStore.ensureLoaded().subscribe({ error: () => this.statusesFailed.set(true) });
  }

  protected setStatus(task: Task, statusId: number): void {
    // Pages with their own task list (All tasks) reload on edits; the project list is patched.
    this.actions.setStatus(taskActionTarget(task), statusId, {
      changed: () => this.tasksStore.edits.update((count) => count + 1),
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
    this.error.set(null);
    // The save waits until the user stops clicking the box. TaskService patches TasksStore, so
    // the page's tasks, and these rows, update once it's saved.
    this.completion.set(task.taskId, checkbox.checked, row.done, {
      sending: () => this.setBusy(task.taskId, true),
      finished: () => this.setBusy(task.taskId, false),
      failed: (error) => {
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
