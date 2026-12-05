import { CdkDropListGroup } from '@angular/cdk/drag-drop';
import { CdkScrollable } from '@angular/cdk/scrolling';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, Observable, Subject, catchError, finalize, map, of, switchMap, tap } from 'rxjs';
import { captureFlip } from '../../../../shared/utils/flip.util';
import { ToastService } from '../../../../shared/services/toast.service';
import { ArchiveUndoService } from '../../../archive/services/archive-undo.service';
import { SettingsStore } from '../../../settings/state/settings.store';
import { StatusesService } from '../../../settings/services/statuses.service';
import { statusColor } from '../../../settings/types/settings.types';
import { ProjectsStore } from '../../../projects/shared/state/projects.store';
import { PrioritiesStore } from '../../../settings/state/priorities.store';
import { mapTaskError, notDueAvailableOn } from '../../task-crud/mappers/task-error.mapper';
import { TaskService } from '../../task-crud/services/task.service';
import { LabelService } from '../../task-organization/services/label.service';
import type { TaskLabel } from '../../shared/types/task.types';
import { BoardControlsState, type BoardGroupBy } from './board-controls.state';
import { BoardColumn, BoardDragState } from './components/board-column/board-column';
import { TaskBoardService } from './services/task-board.service';
import type {
  BoardCard,
  BoardColumnKey,
  BoardFilter,
  BoardMove,
  BoardState,
  BoardStatus,
} from './types/task-board.types';
import {
  BOARD_COLUMNS,
  findCard,
  fullColumnOrder,
  moveAnnouncement,
  moveCard,
  reorderStatusIds,
} from './utils/board-move.util';

export const BOARD_CONFLICT_MESSAGE = 'The board changed elsewhere, so it was reloaded.';

/** The column order the user dragged into, per grouping other than status (that one is saved). */
const GROUP_ORDER_KEY = 'board-group-order';
type GroupOrders = Partial<Record<BoardGroupBy, readonly string[]>>;

function loadGroupOrders(): GroupOrders {
  try {
    const raw = localStorage.getItem(GROUP_ORDER_KEY);
    const saved: unknown = raw ? JSON.parse(raw) : null;
    if (saved && typeof saved === 'object') return saved as GroupOrders;
  } catch {
    // Storage blocked or bad JSON: the default order.
  }
  return {};
}

function saveGroupOrders(orders: GroupOrders): void {
  try {
    localStorage.setItem(GROUP_ORDER_KEY, JSON.stringify(orders));
  } catch {
    // The order just won't outlive the page.
  }
}

interface BoardGroup {
  id: string;
  title: string;
  cards: readonly BoardCard[];
  count: number;
  workflowColumn: BoardColumnKey | null;
  statusId?: number | null;
  accent: string | null;
  /** Project columns only: the project's icon id (null for the default icon). */
  projectIcon?: string | null;
  collapsible: boolean;
  collapsed: boolean;
}

function boardColumnForCategory(category: BoardStatus['category']): BoardColumnKey {
  if (category === 'in_progress') return 'inProgress';
  return category === 'complete' ? 'done' : 'todo';
}

/**
 * A project's tasks as a Kanban board. Cards can also be regrouped by priority, status, label,
 * or project on the all-projects board.
 */
@Component({
  selector: 'app-board-view',
  imports: [CdkDropListGroup, CdkScrollable, BoardColumn],
  // Shared by the columns, so every empty one opens while any card is dragged.
  providers: [BoardDragState],
  templateUrl: './board-view.html',
  styleUrl: './board-view.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BoardView {
  /** Null shows every active project. */
  readonly projectId = input.required<number | null>();
  readonly labels = input<readonly TaskLabel[]>([]);
  /** A new filter object reloads the board, even when its values are unchanged. */
  readonly filter = input.required<BoardFilter>();
  /** Whether filters hide part of the board; moves then save against the full columns. */
  readonly filtersActive = input(false);

  /** A load failed; the page may drop filters the server refused. */
  readonly loadFailed = output<unknown>();
  readonly clearFilters = output<void>();
  readonly newTask = output<void>();

  private readonly api = inject(TaskBoardService);
  private readonly tasks = inject(TaskService);
  private readonly labelService = inject(LabelService);
  private readonly toast = inject(ToastService);
  private readonly archiveUndo = inject(ArchiveUndoService);
  protected readonly projectsStore = inject(ProjectsStore);
  private readonly priorities = inject(PrioritiesStore);
  private readonly statusesApi = inject(StatusesService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  /** Cards on one page of each column, from Settings → Config. */
  protected readonly cardLimit = inject(SettingsStore).boardLimit;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly columns = BOARD_COLUMNS;
  protected readonly board = signal<BoardState | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  /** True while a move is saving; further moves wait so each one saves against fresh columns. */
  protected readonly saving = signal(false);
  /** The column being dragged by its header, by group id. */
  protected readonly draggedGroupId = signal<string | null>(null);
  private readonly groupOrders = signal<GroupOrders>(loadGroupOrders());
  /** Read out by screen readers after a move. */
  protected readonly announcement = signal('');
  /** Set by the Group by menu in the page's toolbar (BoardControls). */
  protected readonly groupBy = (
    inject(BoardControlsState, { optional: true }) ?? new BoardControlsState()
  ).groupBy;

  protected readonly isEmpty = computed(() => {
    const board = this.board();
    if (!board) return false;
    return this.allCards(board).length === 0;
  });

  protected readonly groups = computed(() => {
    const board = this.board();
    if (!board) return [];
    const mode = this.groupBy();
    const cards = this.allCards(board);
    if (mode === 'status') return this.groupsByStatus(cards, board.statuses ?? []);
    const groups =
      mode === 'priority'
        ? this.groupsByPriority(cards)
        : mode === 'project'
          ? this.groupsByProject(cards)
          : this.groupsByLabel(cards);
    return this.inSavedOrder(groups, this.groupOrders()[mode]);
  });

  /** Each load replaces the one before it, so a slow old answer never overwrites a newer one. */
  private readonly loads = new Subject<{ silent: boolean }>();
  private shownProjectId: number | null | undefined = undefined;

  constructor() {
    this.loads
      .pipe(
        switchMap(({ silent }) => {
          if (!silent) this.loading.set(true);
          return this.api.load(this.projectId(), this.filter()).pipe(
            tap(() => this.error.set(null)),
            catchError((error: unknown) => {
              this.error.set(mapTaskError(error).message);
              this.loadFailed.emit(error);
              return EMPTY;
            }),
            finalize(() => this.loading.set(false)),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((board) => this.board.set(board));

    effect(() => {
      const projectId = this.projectId();
      this.filter();
      untracked(() => {
        if (projectId !== this.shownProjectId) {
          this.shownProjectId = projectId;
          this.board.set(null);
          if (projectId !== null && this.groupBy() === 'project') this.groupBy.set('status');
        }
        this.reload();
      });
    });
  }

  /** Loads the board; a silent reload keeps the current board on screen until it answers. */
  protected reload(silent = false): void {
    this.loads.next({ silent });
  }

  protected startStatusReorder(groupId: string): void {
    if (!this.saving()) this.draggedGroupId.set(groupId);
  }

  protected endStatusReorder(): void {
    this.draggedGroupId.set(null);
  }

  /**
   * A column dropped on another by its header takes that place. Status columns save the order to
   * the user's statuses; priority, project and label columns keep it in this browser.
   */
  protected dropStatus({ key, event }: { key: string; event: DragEvent }): void {
    event.preventDefault();
    const movedGroup = this.draggedGroupId();
    this.draggedGroupId.set(null);
    if (movedGroup === null || this.saving()) return;
    const mode = this.groupBy();
    if (mode !== 'status') {
      this.reorderGroups(mode, movedGroup, key);
      return;
    }
    const statusIdOf = (groupId: string) =>
      groupId.startsWith('status-') ? Number(groupId.slice('status-'.length)) : NaN;
    const movedId = statusIdOf(movedGroup);
    const statusId = statusIdOf(key);
    const before = this.board();
    if (!before || !Number.isInteger(movedId) || !Number.isInteger(statusId)) return;

    const currentStatuses = before.statuses ?? [];
    const nextIds = reorderStatusIds(
      currentStatuses.map((status) => status.id),
      movedId,
      statusId,
    );
    if (!nextIds) return;

    const byId = new Map(currentStatuses.map((status) => [status.id, status]));
    const after: BoardState = {
      ...before,
      statuses: nextIds.map((id, sortOrder) => ({
        ...byId.get(id)!,
        sortOrder,
      })),
    };
    const playReorderAnimation = captureFlip(
      this.host.nativeElement.querySelector<HTMLElement>('.board'),
    );
    this.board.set(after);
    afterNextRender(playReorderAnimation, { injector: this.injector });
    this.saving.set(true);
    this.statusesApi
      .reorder(nextIds)
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        error: (error: unknown) => {
          if (this.board() === after) this.board.set(before);
          if (error instanceof HttpErrorResponse && error.status === 409) {
            this.toast.info('The statuses changed elsewhere. The board has been reloaded.');
          } else {
            this.toast.error("Couldn't save the status column order.");
          }
          this.reload(true);
        },
      });
  }

  protected move({ taskId, to, index, fromMenu, statusId }: BoardMove): void {
    if (statusId !== undefined) {
      this.moveToStatus(taskId, statusId, fromMenu);
      return;
    }
    const before = this.board();
    if (!before || this.saving()) return;
    const from = findCard(before, taskId);
    const after = from && moveCard(before, taskId, to, index);
    if (!from || !after) return;

    const card = before.columns[from.column][from.index];
    // Positions are kept per project, so an all-projects move saves into the card's own project.
    const projectId = this.projectId() ?? card.task?.projectId ?? null;
    if (projectId === null) {
      this.toast.error(`Couldn't move “${card.title}”. Please reload the board.`);
      return;
    }
    this.board.set(after);
    this.saving.set(true);
    this.announcement.set(moveAnnouncement(after, taskId, card.title));
    if (fromMenu) this.focusMoveButton(taskId);

    this.columnOrder(projectId, to, after, taskId)
      .pipe(
        switchMap((taskIds) => this.api.reorder(projectId, to, taskIds)),
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => this.moved(card, from.column, to),
        error: (error: unknown) => this.moveFailed(error, card, before, after),
      });
  }

  /** Moves a priority, project or label column and remembers the order for that grouping. */
  private reorderGroups(mode: BoardGroupBy, movedId: string, targetId: string): void {
    const next = reorderStatusIds(
      this.groups().map((group) => group.id),
      movedId,
      targetId,
    );
    if (!next) return;
    const playReorderAnimation = captureFlip(
      this.host.nativeElement.querySelector<HTMLElement>('.board'),
    );
    const orders = { ...this.groupOrders(), [mode]: next };
    this.groupOrders.set(orders);
    saveGroupOrders(orders);
    afterNextRender(playReorderAnimation, { injector: this.injector });
  }

  /** Columns in the order last dragged into; new ones keep their place after the known ones. */
  private inSavedOrder(groups: BoardGroup[], order: readonly string[] | undefined): BoardGroup[] {
    if (!order?.length) return groups;
    const rank = new Map(order.map((id, index) => [id, index]));
    return groups
      .map((group, index) => ({ group, rank: rank.get(group.id) ?? order.length + index }))
      .sort((left, right) => left.rank - right.rank)
      .map(({ group }) => group);
  }

  /**
   * A card dragged to another priority, project or label group takes that value. Dropped on a
   * label, it swaps the label it was dragged from for that one; dropped on No label, it loses all.
   */
  protected regroup({ taskId, from, to }: { taskId: number; from: string; to: string }): void {
    const board = this.board();
    const card = board && this.allCards(board).find((item) => item.taskId === taskId);
    const task = card?.task;
    if (!board || !card || !task || from === to || this.saving()) return;

    let save: Observable<unknown> | null = null;
    let done = '';
    const groupId = (prefix: string, id: string) => Number(id.slice(prefix.length));
    if (to.startsWith('priority-') && to !== 'priority-none') {
      const priorityId = groupId('priority-', to);
      if (priorityId === task.priorityId) return;
      save = this.tasks.update(taskId, { priorityId });
      done = `set to ${this.priorities.nameOf(priorityId)} priority`;
    } else if (to.startsWith('project-')) {
      const project =
        to === 'project-inbox'
          ? this.projectsStore.inbox()
          : this.projectsStore.byId(groupId('project-', to));
      if (!project || project.projectId === task.projectId) return;
      save = this.tasks.update(taskId, { projectId: project.projectId });
      done = `moved to ${project.isInbox ? 'Inbox' : project.name}`;
    } else if (to.startsWith('label-')) {
      const current = task.labels.map((label) => label.labelId);
      const fromLabel =
        from.startsWith('label-') && from !== 'label-none' ? groupId('label-', from) : null;
      const toLabel = to === 'label-none' ? null : groupId('label-', to);
      const next =
        toLabel === null
          ? []
          : [...new Set([...current.filter((id) => id !== fromLabel), toLabel])];
      save = this.labelService.syncTaskLabels(taskId, current, next);
      const name = this.labels().find((label) => label.labelId === toLabel)?.name;
      done = toLabel === null ? 'has no labels now' : `labelled ${name ?? 'with that label'}`;
    }
    if (!save) return;

    this.saving.set(true);
    this.announcement.set(`“${card.title}” ${done}.`);
    save
      .pipe(
        switchMap(() => this.api.load(this.projectId(), this.filter())),
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (updated) => {
          this.board.set(updated);
          this.toast.neutral(`“${card.title}” ${done}`);
        },
        error: (error: unknown) => {
          this.toast.error(`Couldn't move “${card.title}”. ${mapTaskError(error).message}`);
          this.announcement.set(`“${card.title}” was not moved.`);
          this.reload(true);
        },
      });
  }

  private moveToStatus(taskId: number, statusId: number, fromMenu = false): void {
    const board = this.board();
    const card = board && this.allCards(board).find((item) => item.taskId === taskId);
    const status = board?.statuses?.find((item) => item.id === statusId);
    if (!board || !card || !status || card.task?.statusId === statusId || this.saving()) return;

    this.saving.set(true);
    this.announcement.set(`“${card.title}” moved to ${status.name}.`);
    if (fromMenu) this.focusMoveButton(taskId);
    this.tasks
      .update(taskId, { statusId })
      .pipe(
        switchMap((response) => {
          if (response.isDone !== card.isDone) {
            this.tasks.announceCompletion({
              taskId,
              completedAt: response.doneAt,
              ...(response.statusId === undefined ? {} : { statusId: response.statusId }),
              ...(response.status === undefined ? {} : { status: response.status }),
            });
          }
          return this.api.load(this.projectId(), this.filter());
        }),
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (updated) => this.board.set(updated),
        error: () => {
          this.toast.error(`Couldn't move “${card.title}” to ${status.name}.`);
          this.announcement.set(`“${card.title}” was not moved.`);
          this.reload(true);
        },
      });
  }

  /** Takes the card off the board at once; a failure or Undo puts it back. */
  protected archive(card: BoardCard): void {
    const before = this.board();
    if (!before) return;
    const from =
      findCard(before, card.taskId) ??
      (card.isDone && before.allCards?.some((item) => item.taskId === card.taskId)
        ? { column: 'done' as const, index: -1 }
        : null);
    if (!from) return;
    const after: BoardState = {
      columns: {
        ...before.columns,
        [from.column]: before.columns[from.column].filter((item) => item.taskId !== card.taskId),
      },
      counts: { ...before.counts, [from.column]: Math.max(before.counts[from.column] - 1, 0) },
      ...(before.allCards
        ? { allCards: before.allCards.filter((item) => item.taskId !== card.taskId) }
        : {}),
    };

    this.archiveUndo.archive(
      { kind: 'task', id: card.taskId, name: card.title },
      {
        apply: () => {
          this.board.set(after);
          this.announcement.set(`“${card.title}” was archived.`);
        },
        rollback: () => {
          // Only put the card back if nothing has replaced the board since, e.g. a reload.
          if (this.board() === after) this.board.set(before);
          else this.reload(true);
        },
      },
    );
  }

  /**
   * The ids to save for the target column. The server needs the whole column, so when filters
   * hide part of it the unfiltered board is fetched and the card placed next to its neighbours.
   */
  private columnOrder(
    projectId: number,
    column: BoardColumnKey,
    board: BoardState,
    taskId: number,
  ): Observable<number[]> {
    const visibleIds = board.columns[column].map((card) => card.taskId);
    // The all-projects board mixes projects, so it always places the card among its own.
    if (!this.filtersActive() && this.projectId() !== null) return of(visibleIds);
    return this.api.get(projectId).pipe(
      map((full) =>
        fullColumnOrder(
          full.columns[column].map((task) => task.id),
          visibleIds,
          taskId,
        ),
      ),
    );
  }

  private moved(card: BoardCard, from: BoardColumnKey, to: BoardColumnKey): void {
    const completed = to === 'done';
    if (completed === (from === 'done')) return;
    this.tasks.announceCompletion({
      taskId: card.taskId,
      completedAt: completed ? new Date().toISOString() : null,
    });
    // Completed tasks leave this board; repeating tasks may also have a new open occurrence.
    this.reload(true);
  }

  private moveFailed(error: unknown, card: BoardCard, before: BoardState, after: BoardState): void {
    // Only put the card back if nothing has replaced the board since, e.g. a reload.
    if (this.board() === after) this.board.set(before);
    if (notDueAvailableOn(error)) {
      this.toast.info(mapTaskError(error).message);
      this.announcement.set(`“${card.title}” was not moved.`);
      return;
    }
    const stale =
      error instanceof HttpErrorResponse && (error.status === 409 || error.status === 404);
    if (stale) {
      this.toast.info(BOARD_CONFLICT_MESSAGE);
      this.reload(true);
    } else {
      this.toast.error(`Couldn't move “${card.title}”. It has been put back.`);
    }
    this.announcement.set(`“${card.title}” was not moved.`);
  }

  /** Keeps keyboard focus on a card moved with its menu, which re-renders in its new place. */
  private focusMoveButton(taskId: number): void {
    afterNextRender(
      () =>
        this.host.nativeElement.querySelector<HTMLElement>(`#board-card-${taskId}-move`)?.focus(),
      { injector: this.injector },
    );
  }

  private allCards(board: BoardState): readonly BoardCard[] {
    return (
      board.allCards ?? [...board.columns.todo, ...board.columns.inProgress, ...board.columns.done]
    );
  }

  private groupsByStatus(
    cards: readonly BoardCard[],
    statuses: readonly BoardStatus[],
  ): BoardGroup[] {
    const ordered = [...statuses].sort(
      (left, right) => left.sortOrder - right.sortOrder || left.id - right.id,
    );
    const knownIds = new Set(ordered.map((status) => status.id));
    const groups = ordered.map((status): BoardGroup => ({
      id: `status-${status.id}`,
      title: status.name,
      statusId: status.id,
      cards: cards.filter((card) => card.task?.statusId === status.id),
      count: 0,
      workflowColumn: boardColumnForCategory(status.category),
      accent: statusColor(status),
      collapsible: false,
      collapsed: false,
    }));
    const unassigned = cards.filter(
      (card) => !card.task?.statusId || !knownIds.has(card.task.statusId),
    );
    if (unassigned.length) {
      groups.push({
        id: 'status-none',
        title: 'No status',
        statusId: null,
        cards: unassigned,
        count: unassigned.length,
        workflowColumn: null,
        accent: null,
        collapsible: false,
        collapsed: false,
      });
    }
    return groups.map((group) => ({ ...group, count: group.cards.length }));
  }

  private groupsByPriority(cards: readonly BoardCard[]): BoardGroup[] {
    const levels = this.priorities.allLevels();
    const groups: BoardGroup[] = levels.map((level) => ({
      id: `priority-${level.id}`,
      title: level.name,
      cards: cards.filter((card) => card.task?.priorityId === level.id),
      count: 0,
      workflowColumn: null,
      accent: level.color,
      collapsible: false,
      collapsed: false,
    }));
    const knownIds = new Set(levels.map((level) => level.id));
    const unassigned = cards.filter((card) => !card.task || !knownIds.has(card.task.priorityId));
    if (unassigned.length) {
      groups.push({
        id: 'priority-none',
        title: 'No priority',
        cards: unassigned,
        count: 0,
        workflowColumn: null,
        accent: null,
        collapsible: false,
        collapsed: false,
      });
    }
    return groups.map((group) => ({ ...group, count: group.cards.length }));
  }

  private groupsByProject(cards: readonly BoardCard[]): BoardGroup[] {
    const selectedProjectId = this.projectId();
    const activeProjects = this.projectsStore
      .active()
      .filter((project) => selectedProjectId === null || project.projectId === selectedProjectId);
    const projectsById = new Map(
      this.projectsStore.projects().map((project) => [project.projectId, project]),
    );
    const groups = new Map<string, BoardGroup>();
    const addProject = (
      id: string,
      title: string,
      accent: string | null,
      icon: string | null,
    ): BoardGroup => {
      const group: BoardGroup = {
        id,
        title,
        cards: [],
        count: 0,
        workflowColumn: null,
        accent,
        projectIcon: icon,
        collapsible: false,
        collapsed: false,
      };
      groups.set(id, group);
      return group;
    };

    const inbox = this.projectsStore.inbox();
    if (selectedProjectId === null || inbox?.projectId === selectedProjectId) {
      addProject(
        'project-inbox',
        inbox?.name ?? 'Inbox',
        inbox?.color ?? null,
        inbox?.icon ?? null,
      );
    }
    for (const project of activeProjects) {
      if (!project.isInbox) {
        addProject(
          `project-${project.projectId}`,
          project.name,
          project.color,
          project.icon ?? null,
        );
      }
    }

    const grouped = new Map<string, BoardCard[]>();
    for (const card of cards) {
      const taskProjectId = card.task?.projectId ?? 0;
      const project = projectsById.get(taskProjectId);
      const id =
        taskProjectId === 0 || project?.isInbox ? 'project-inbox' : `project-${taskProjectId}`;
      if (!groups.has(id)) {
        addProject(
          id,
          project?.name ?? (taskProjectId === 0 ? 'Inbox' : `Project ${taskProjectId}`),
          project?.color ?? null,
          project?.icon ?? null,
        );
      }
      const list = grouped.get(id) ?? [];
      list.push(card);
      grouped.set(id, list);
    }
    return [...groups.values()].map((group) => {
      const groupCards = grouped.get(group.id) ?? [];
      return { ...group, cards: groupCards, count: groupCards.length };
    });
  }

  private groupsByLabel(cards: readonly BoardCard[]): BoardGroup[] {
    const labels = new Map<number, TaskLabel>(this.labels().map((label) => [label.labelId, label]));
    for (const card of cards) {
      for (const label of card.task?.labels ?? []) {
        if (!labels.has(label.labelId)) labels.set(label.labelId, label);
      }
    }
    const groups: BoardGroup[] = [...labels.values()].map((label) => {
      const groupCards = cards.filter((card) =>
        card.task?.labels.some((taskLabel) => taskLabel.labelId === label.labelId),
      );
      return {
        id: `label-${label.labelId}`,
        title: label.name,
        cards: groupCards,
        count: groupCards.length,
        workflowColumn: null,
        accent: label.color,
        collapsible: false,
        collapsed: false,
      };
    });
    const withoutLabels = cards.filter((card) => !card.task?.labels.length);
    groups.push({
      id: 'label-none',
      title: 'No label',
      cards: withoutLabels,
      count: withoutLabels.length,
      workflowColumn: null,
      accent: null,
      collapsible: false,
      collapsed: false,
    });
    return groups;
  }
}
