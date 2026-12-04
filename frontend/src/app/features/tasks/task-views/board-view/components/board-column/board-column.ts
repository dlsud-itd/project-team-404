import { ProjectIcon } from '../../../../../projects/shared/components/project-icon/project-icon';
import { CdkDrag, CdkDropList, type CdkDragDrop } from '@angular/cdk/drag-drop';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injectable,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { Pager, clampPage } from '../../../../../../shared/components/pager/pager';
import type {
  BoardCard as BoardCardModel,
  BoardColumnKey,
  BoardMove,
  BoardStatus,
} from '../../types/task-board.types';
import { BOARD_COLUMN_NAMES } from '../../utils/board-move.util';
import { BoardCard } from '../board-card/board-card';

/** Long-press before a touch drag starts, so a swipe still scrolls the board. */
const DRAG_START_DELAY = { touch: 250, mouse: 0 };

/** Whether a card is being dragged anywhere on the board; empty columns open while it is. */
@Injectable()
export class BoardDragState {
  readonly cardDragging = signal(false);
}

function isBoardColumnKey(key: string): key is BoardColumnKey {
  return key === 'todo' || key === 'inProgress' || key === 'done';
}

/**
 * One board group. Status groups are draggable; Done can be collapsed while keeping a slim drop zone.
 * An empty group folds to a slim strip with its name, and opens while a card is being dragged.
 */
@Component({
  selector: 'app-board-column',
  imports: [CdkDropList, CdkDrag, BoardCard, Pager, ProjectIcon],
  templateUrl: './board-column.html',
  styleUrl: './board-column.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.compact]': 'compact()' },
})
export class BoardColumn {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly dragState = inject(BoardDragState, { optional: true }) ?? new BoardDragState();

  readonly key = input.required<string>();
  /** Null for non-status groups, where cards cannot be moved between workflow columns. */
  readonly workflowColumn = input<BoardColumnKey | null>(null);
  readonly statusId = input<number | null>(null);
  readonly statusTargets = input<readonly BoardStatus[] | null>(null);
  readonly title = input<string | null>(null);
  readonly accent = input<string | null>(null);
  /** Set only for project columns: the heading shows the project icon instead of a dot. */
  readonly projectIcon = input<string | null | undefined>(undefined);
  readonly showAccent = input(true);
  readonly moveEnabled = input(true);
  /**
   * Priority, project and label groups: a card can be dragged to another group, which changes
   * that field of the task. There is no order inside these groups.
   */
  readonly regroupable = input(false);
  readonly reorderable = input(false);
  readonly statusDragging = input(false);
  readonly cards = input.required<readonly BoardCardModel[]>();
  /** Every matching task in the column; Done can hold more than it shows. */
  readonly count = input.required<number>();
  /** Null on the all-projects board; each card then links through its own project. */
  readonly projectId = input.required<number | null>();
  /** Shows each card's project, for the all-projects board. */
  readonly showProject = input(false);
  readonly collapsible = input(false);
  readonly collapsed = input(false);
  /** True while a move is saving; dragging and the Move menus wait for it. */
  readonly busy = input(false);
  /** Cards on one page; null shows them all. */
  readonly limit = input<number | null>(null);

  readonly moved = output<BoardMove>();
  /** A card dropped here from another priority, project or label group. */
  readonly regrouped = output<{ taskId: number; from: string; to: string }>();
  readonly toggled = output<void>();
  /** A card's menu asked to archive it. */
  readonly archived = output<BoardCardModel>();
  /** A card's task changed through its actions menu; the board reloads. */
  readonly changed = output<void>();
  /** Column reordering by dragging the header; each carries the column's key. */
  readonly statusDragStarted = output<string>();
  readonly statusDragEnded = output<void>();
  readonly statusDropped = output<{ key: string; event: DragEvent }>();

  protected readonly statusDropTarget = signal(false);
  /** Cards can be picked up: workflow moves, or a change of priority, project or label. */
  protected readonly dragEnabled = computed(() => this.moveEnabled() || this.regroupable());
  protected readonly dragDelay = DRAG_START_DELAY;
  protected readonly name = computed(() => {
    const title = this.title();
    if (title) return title;
    const key = this.key();
    return isBoardColumnKey(key) ? BOARD_COLUMN_NAMES[key] : key;
  });
  protected readonly actualWorkflowColumn = computed<BoardColumnKey | null>(() => {
    const column = this.workflowColumn();
    if (column !== null) return column;
    const key = this.key();
    return isBoardColumnKey(key) ? key : null;
  });
  protected readonly cardColumn = computed<BoardColumnKey>(
    () => this.actualWorkflowColumn() ?? 'todo',
  );
  protected readonly headingId = computed(() => `board-column-${this.key()}`);
  protected readonly listId = computed(() => `board-column-${this.key()}-list`);
  /** Done only returns the most recent tasks. */
  protected readonly truncated = computed(() => this.count() > this.cards().length);

  /** Folded to a slim strip: nothing in it, and no card is being dragged. */
  protected readonly compact = computed(
    () => this.count() === 0 && this.cards().length === 0 && !this.dragState.cardDragging(),
  );

  /** The page picked in the pager, like the list view; a new page size starts again at 1. */
  private readonly pageWanted = signal(0);
  private readonly resetPage = effect(() => {
    this.limit();
    untracked(() => this.pageWanted.set(0));
  });
  /** Pulled back when moving cards out emptied the last page. */
  protected readonly page = computed(() => {
    const limit = this.limit();
    return limit === null ? 0 : clampPage(this.pageWanted(), this.cards().length, limit);
  });
  /** Where this page starts in the whole column, so moves save the card's real position. */
  protected readonly offset = computed(() => this.page() * (this.limit() ?? 0));
  protected readonly visibleCards = computed(() => {
    const limit = this.limit();
    if (limit === null) return this.cards();
    return this.cards().slice(this.offset(), this.offset() + limit);
  });

  protected setPage(page: number): void {
    this.pageWanted.set(page);
  }

  /**
   * Opens every folded column straight away, in the DOM, because the drag measures where each
   * column is right after this and would miss a column that only widened on the next render.
   */
  protected cardDragStarted(): void {
    this.host.nativeElement
      .closest('.board')
      ?.querySelectorAll('app-board-column.compact')
      .forEach((column) => column.classList.remove('compact'));
    this.dragState.cardDragging.set(true);
  }

  protected cardDragEnded(): void {
    this.dragState.cardDragging.set(false);
  }

  protected startStatusDrag(event: DragEvent): void {
    if (!this.reorderable()) return;
    event.dataTransfer?.setData('text/plain', this.key());
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
    const header = event.currentTarget;
    if (header instanceof HTMLElement && event.dataTransfer) {
      const column = header.closest<HTMLElement>('.column');
      if (column) {
        const bounds = column.getBoundingClientRect();
        column.classList.add('status-dragging');
        event.dataTransfer.setDragImage(
          column,
          event.clientX - bounds.left,
          event.clientY - bounds.top,
        );
      }
    }
    this.statusDragStarted.emit(this.key());
  }

  protected allowStatusDrop(event: DragEvent): void {
    if (this.reorderable()) {
      event.preventDefault();
      this.statusDropTarget.set(true);
    }
  }

  protected leaveStatusDrop(event: DragEvent): void {
    const column = event.currentTarget;
    if (column instanceof HTMLElement && event.relatedTarget instanceof Node) {
      if (column.contains(event.relatedTarget)) return;
    }
    this.statusDropTarget.set(false);
  }

  protected dropStatus(event: DragEvent): void {
    this.statusDropTarget.set(false);
    if (!this.reorderable()) return;
    event.preventDefault();
    this.statusDropped.emit({ key: this.key(), event });
  }

  protected endStatusDrag(event: DragEvent): void {
    const header = event.currentTarget;
    if (header instanceof HTMLElement) {
      header.closest<HTMLElement>('.column')?.classList.remove('status-dragging');
    }
    this.statusDragEnded.emit();
  }

  protected drop(event: CdkDragDrop<string, string, number>): void {
    if (this.regroupable() && !this.moveEnabled()) {
      if (event.previousContainer !== event.container) {
        this.regrouped.emit({
          taskId: event.item.data,
          from: event.previousContainer.data,
          to: this.key(),
        });
      }
      return;
    }
    const column = this.actualWorkflowColumn();
    if (!this.moveEnabled() || column === null) return;
    if (event.previousContainer === event.container && event.previousIndex === event.currentIndex) {
      return;
    }
    if (this.statusId() !== null && event.previousContainer === event.container) return;
    this.moved.emit({
      taskId: event.item.data,
      to: column,
      index: this.offset() + event.currentIndex,
      ...(this.statusId() === null ? {} : { statusId: this.statusId()! }),
    });
  }

  protected moveToStatus(card: BoardCardModel, statusId: number): void {
    const target = this.statusTargets()?.find((status) => status.id === statusId);
    if (!this.moveEnabled() || !target) return;
    this.moved.emit({
      taskId: card.taskId,
      to: categoryColumn(target.category),
      index: 0,
      statusId,
      fromMenu: true,
    });
  }

  protected moveTo(card: BoardCardModel, to: BoardColumnKey): void {
    if (!this.moveEnabled()) return;
    // A card sent to another column with the menu goes to the top, where it is easy to find.
    this.moved.emit({ taskId: card.taskId, to, index: 0, fromMenu: true });
  }

  protected moveBy(card: BoardCardModel, index: number, delta: -1 | 1): void {
    const column = this.actualWorkflowColumn();
    if (!this.moveEnabled()) return;
    if (column === null) return;
    this.moved.emit({
      taskId: card.taskId,
      to: column,
      index: this.offset() + index + delta,
      fromMenu: true,
    });
  }
}

function categoryColumn(category: BoardStatus['category']): BoardColumnKey {
  if (category === 'in_progress') return 'inProgress';
  return category === 'complete' ? 'done' : 'todo';
}
