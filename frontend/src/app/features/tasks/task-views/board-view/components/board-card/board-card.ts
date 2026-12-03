import { ProjectIcon } from '../../../../../projects/shared/components/project-icon/project-icon';
import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SessionService } from '../../../../../auth/session/session.service';
import { ProjectsStore } from '../../../../../projects/shared/state/projects.store';
import { PrioritiesStore } from '../../../../../settings/state/priorities.store';
import { TaskDateLabel } from '../../../../shared/components/task-date-label/task-date-label';
import { taskDueDate } from '../../../../shared/utils/task-due-date.util';
import { TaskPressDirective } from '../../../../shared/directives/task-press.directive';
import { TaskActionsService } from '../../../../task-actions/task-actions.service';
import type {
  TaskActionHooks,
  TaskActionTarget,
  TaskMenuOrigin,
} from '../../../../task-actions/task-actions.types';
import { taskActionTarget } from '../../../../task-actions/utils/task-action-target.util';
import { instantToDate, userTimeZone } from '../../../../task-scheduling/utils/date-format.util';
import { StreakBadge } from '../../../../task-streaks/components/streak-badge/streak-badge';
import type {
  BoardCard as BoardCardModel,
  BoardColumnKey,
  BoardStatus,
} from '../../types/task-board.types';
import { BOARD_COLUMNS, BOARD_COLUMN_NAMES } from '../../utils/board-move.util';

/** How many labels a card shows before "+2". */
const MAX_LABELS = 3;

/**
 * One task on the board. The title opens the task; the "Move" menu is the keyboard (and
 * touch) alternative to dragging.
 */
@Component({
  selector: 'app-board-card',
  imports: [
    RouterLink,
    CdkMenuTrigger,
    CdkMenu,
    CdkMenuItem,
    StreakBadge,
    TaskDateLabel,
    TaskPressDirective,
    ProjectIcon,
  ],
  templateUrl: './board-card.html',
  styleUrl: './board-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BoardCard {
  readonly card = input.required<BoardCardModel>();
  /** The board's project; null on the all-projects board, where the task's own is used. */
  readonly projectId = input.required<number | null>();
  /** Shows the card's project (a dot and its name), for the all-projects board. */
  readonly showProject = input(false);
  readonly column = input.required<BoardColumnKey>();
  readonly statusTargets = input<readonly BoardStatus[] | null>(null);
  /** Non-status groups keep task actions but do not offer workflow moves. */
  readonly allowMove = input(true);
  readonly canMoveUp = input(false);
  readonly canMoveDown = input(false);
  /**
   * True while another move is saving. The menu's items are disabled rather than the button, so
   * keyboard focus can stay on the button of a card that was just moved.
   */
  readonly disabled = input(false);

  readonly moveTo = output<BoardColumnKey>();
  readonly moveToStatus = output<number>();
  readonly moveBy = output<-1 | 1>();
  /** The menu's "Archive"; the board takes the card off and shows the Undo toast. */
  readonly archive = output<void>();
  /** A task actions menu change the board should reload for (project, dates, an edit). */
  readonly changed = output<void>();

  private readonly priorities = inject(PrioritiesStore);
  private readonly projects = inject(ProjectsStore);
  private readonly session = inject(SessionService);
  private readonly actions = inject(TaskActionsService);

  protected readonly columns = BOARD_COLUMNS;
  protected readonly columnNames = BOARD_COLUMN_NAMES;

  protected readonly task = computed(() => this.card().task);
  protected readonly menuButtonId = computed(() => `board-card-${this.card().taskId}-move`);
  /** The project the card's task belongs to, which its link goes through. */
  protected readonly taskProjectId = computed(() => {
    const projectId = this.task()?.projectId;
    if (projectId === 0) return this.projects.inbox()?.projectId ?? this.projectId();
    return projectId ?? this.projectId();
  });
  protected readonly project = computed(() => {
    const id = this.task()?.projectId;
    if (id === 0) return this.projects.inbox();
    if (id !== undefined) return this.projects.byId(id) ?? null;
    const projectId = this.projectId();
    return projectId === null ? null : (this.projects.byId(projectId) ?? null);
  });
  /** Priority details for the card's tooltip and accessible label; null when unavailable. */
  protected readonly tone = computed(() => {
    const task = this.task();
    return task ? this.priorities.toneOf(task.priorityId) : null;
  });
  protected readonly labels = computed(() => this.task()?.labels.slice(0, MAX_LABELS) ?? []);
  protected readonly hiddenLabels = computed(() =>
    Math.max(0, (this.task()?.labels.length ?? 0) - MAX_LABELS),
  );
  /** Servers without configurable statuses keep the old column menu (Move to, Move up/down). */
  protected readonly legacyMenu = computed(() => this.allowMove() && this.statusTargets() === null);
  protected readonly menuLabel = computed(
    () => `${this.legacyMenu() ? 'Move' : 'Actions for'} ${this.card().title}`,
  );
  protected readonly due = computed(() => {
    const task = this.task();
    return task ? taskDueDate(task) : null;
  });
  protected readonly today = computed(() =>
    instantToDate(new Date().toISOString(), userTimeZone(this.session.currentUser()?.timezone)),
  );
  /** An open task due before today, in the user's timezone. */
  protected readonly overdue = computed(() => {
    const dueDate = this.due();
    if (!dueDate || this.card().isDone) return false;
    const today = instantToDate(
      new Date().toISOString(),
      userTimeZone(this.session.currentUser()?.timezone),
    );
    return dueDate < today;
  });

  protected openMenu(origin: TaskMenuOrigin): void {
    this.actions.openMenu(this.target(), origin, this.hooks());
  }

  /** Holding the card moves it to the default In progress status. */
  protected start(): void {
    if (this.disabled() || this.task()?.status?.category === 'in_progress') return;
    this.actions.setDefaultStatus(this.target(), 'in_progress', this.hooks());
  }

  private target(): TaskActionTarget {
    const card = this.card();
    return card.task
      ? { ...taskActionTarget(card.task), isDone: card.isDone }
      : {
          taskId: card.taskId,
          projectId: this.taskProjectId(),
          title: card.title,
          statusId: null,
          isDone: card.isDone,
          isRecurring: false,
        };
  }

  /** Status changes and archiving go through the board, which keeps its own saving state. */
  private hooks(): TaskActionHooks {
    const statusMoves = this.allowMove() && this.statusTargets() !== null;
    return {
      overrideArchive: () => this.archive.emit(),
      ...(statusMoves
        ? { overrideStatus: (statusId: number) => this.moveToStatus.emit(statusId) }
        : {}),
      changed: () => this.changed.emit(),
    };
  }
}
