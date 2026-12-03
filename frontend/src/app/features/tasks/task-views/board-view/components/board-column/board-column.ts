import { ProjectIcon } from '../../../../../projects/shared/components/project-icon/project-icon';
import { CdkDrag, CdkDropList, type CdkDragDrop } from '@angular/cdk/drag-drop';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { ShowMore } from '../../../../../../shared/components/show-more/show-more';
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

function isBoardColumnKey(key: string): key is BoardColumnKey {
  return key === 'todo' || key === 'inProgress' || key === 'done';
}

/**
 * One board group. Status groups are draggable; Done can be collapsed while keeping a slim drop zone.
 */
@Component({
  selector: 'app-board-column',
  imports: [CdkDropList, CdkDrag, BoardCard, ShowMore, ProjectIcon],
  templateUrl: './board-column.html',
  styleUrl: './board-column.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BoardColumn {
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
  /** Cards shown before "Show more"; null shows them all. */
  readonly limit = input<number | null>(null);

  readonly moved = output<BoardMove>();
  readonly toggled = output<void>();
  /** A card's menu asked to archive it. */
  readonly archived = output<BoardCardModel>();
  /** A card's task changed through its actions menu; the board reloads. */
  readonly changed = output<void>();
  readonly statusDragStarted = output<number>();
  readonly statusDragEnded = output<void>();
  readonly statusDropped = output<{ statusId: number; event: DragEvent }>();

  protected readonly statusDropTarget = signal(false);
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

  /** Cards added by "Show more"; a new limit starts again from it. */
  private readonly extra = signal(0);
  private readonly resetExtra = effect(() => {
    this.limit();
    untracked(() => this.extra.set(0));
  });
  /** The cards on screen. Hidden ones are at the end, so drag positions still line up. */
  protected readonly visibleCards = computed(() => {
    const limit = this.limit();
    return limit === null ? this.cards() : this.cards().slice(0, limit + this.extra());
  });

  protected showMore(): void {
    this.extra.update((extra) => extra + (this.limit() ?? 0));
  }

  protected startStatusDrag(event: DragEvent): void {
    const statusId = this.statusId();
    if (!this.reorderable() || statusId === null) return;
    event.dataTransfer?.setData('text/plain', String(statusId));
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
    this.statusDragStarted.emit(statusId);
  }

  protected allowStatusDrop(event: DragEvent): void {
    if (this.reorderable() && this.statusId() !== null) {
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
    const statusId = this.statusId();
    if (!this.reorderable() || statusId === null) return;
    event.preventDefault();
    this.statusDropped.emit({ statusId, event });
  }

  protected endStatusDrag(event: DragEvent): void {
    const header = event.currentTarget;
    if (header instanceof HTMLElement) {
      header.closest<HTMLElement>('.column')?.classList.remove('status-dragging');
    }
    this.statusDragEnded.emit();
  }

  protected drop(event: CdkDragDrop<string, string, number>): void {
    const column = this.actualWorkflowColumn();
    if (!this.moveEnabled() || column === null) return;
    if (event.previousContainer === event.container && event.previousIndex === event.currentIndex) {
      return;
    }
    if (this.statusId() !== null && event.previousContainer === event.container) return;
    this.moved.emit({
      taskId: event.item.data,
      to: column,
      index: event.currentIndex,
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
    this.moved.emit({ taskId: card.taskId, to: column, index: index + delta, fromMenu: true });
  }
}

function categoryColumn(category: BoardStatus['category']): BoardColumnKey {
  if (category === 'in_progress') return 'inProgress';
  return category === 'complete' ? 'done' : 'todo';
}
