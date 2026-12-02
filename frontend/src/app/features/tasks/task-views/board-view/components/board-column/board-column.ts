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
} from '../../types/task-board.types';
import { BOARD_COLUMN_NAMES } from '../../utils/board-move.util';
import { BoardCard } from '../board-card/board-card';

/** Long-press before a touch drag starts, so a swipe still scrolls the board. */
const DRAG_START_DELAY = { touch: 250, mouse: 0 };

/**
 * One board column. Its drop list joins the board's cdkDropListGroup, so cards can be dragged
 * between columns. Done can be collapsed; it then keeps a slim drop zone.
 */
@Component({
  selector: 'app-board-column',
  imports: [CdkDropList, CdkDrag, BoardCard, ShowMore],
  templateUrl: './board-column.html',
  styleUrl: './board-column.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BoardColumn {
  readonly key = input.required<BoardColumnKey>();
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

  protected readonly dragDelay = DRAG_START_DELAY;
  protected readonly name = computed(() => BOARD_COLUMN_NAMES[this.key()]);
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

  protected drop(event: CdkDragDrop<BoardColumnKey, BoardColumnKey, number>): void {
    if (event.previousContainer === event.container && event.previousIndex === event.currentIndex) {
      return;
    }
    this.moved.emit({ taskId: event.item.data, to: this.key(), index: event.currentIndex });
  }

  protected moveTo(card: BoardCardModel, to: BoardColumnKey): void {
    // A card sent to another column with the menu goes to the top, where it is easy to find.
    this.moved.emit({ taskId: card.taskId, to, index: 0, fromMenu: true });
  }

  protected moveBy(card: BoardCardModel, index: number, delta: -1 | 1): void {
    this.moved.emit({ taskId: card.taskId, to: this.key(), index: index + delta, fromMenu: true });
  }
}
