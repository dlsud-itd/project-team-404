import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

/**
 * "‹ 1 / 5 ›" under a list shown a page at a time; clicking the page number turns it into a box
 * to type a page into. Hidden when everything fits on one page. `page` counts from 0.
 */
@Component({
  selector: 'app-pager',
  host: { '[style.display]': 'pages() > 1 ? null : "none"' },
  template: `
    <nav class="pager" [attr.aria-label]="noun() + ' pages'">
      <button
        type="button"
        class="arrow"
        [disabled]="page() === 0"
        [attr.aria-label]="'Previous ' + noun()"
        title="Previous"
        (click)="pageChange.emit(page() - 1)"
      >
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m10 4-4 4 4 4" /></svg>
      </button>
      <p class="position" aria-live="polite">
        @if (editing()) {
          <input
            #pageInput
            class="page-input"
            type="number"
            inputmode="numeric"
            min="1"
            [max]="pages()"
            [value]="page() + 1"
            [style.width]="numberWidth()"
            [attr.aria-label]="'Go to page, 1 to ' + pages()"
            (keydown.enter)="go(pageInput.value, true)"
            (keydown.escape)="cancel($event)"
            (blur)="go(pageInput.value)"
          />
        } @else {
          <button
            type="button"
            class="current"
            [style.width]="numberWidth()"
            title="Go to page…"
            [attr.aria-label]="'Page ' + (page() + 1) + ' of ' + pages() + '. Go to page'"
            (click)="edit()"
          >
            {{ page() + 1 }}
          </button>
        }
        <span class="of" aria-hidden="true">/ {{ pages() }}</span>
        <span class="visually-hidden">, {{ first() }} to {{ last() }} of {{ total() }}</span>
      </p>
      <button
        type="button"
        class="arrow"
        [disabled]="page() >= pages() - 1"
        [attr.aria-label]="'Next ' + noun()"
        title="Next"
        (click)="pageChange.emit(page() + 1)"
      >
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m6 4 4 4-4 4" /></svg>
      </button>
    </nav>
  `,
  styles: `
    :host {
      display: flex;
      justify-content: flex-end;
      margin-top: 0.75rem;
    }
    .pager {
      display: flex;
      align-items: center;
      gap: 0.25rem;
    }
    .position {
      display: flex;
      align-items: center;
      margin: 0 0.375rem;
      color: var(--ink);
      font-size: var(--text-sm);
      font-variant-numeric: tabular-nums;
    }
    /* The page number: sized to its digits, so "1 / 5" reads evenly; a box shows on hover. */
    .current,
    .page-input {
      box-sizing: border-box;
      height: 1.75rem;
      padding: 0 0.3rem;
      border: 1px solid transparent;
      border-radius: 0.375rem;
      background: none;
      color: var(--ink);
      font: inherit;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      text-align: center;
    }
    .current {
      cursor: text;
      &:hover {
        border-color: var(--divider);
        background: var(--hover-bg);
      }
      &:focus-visible {
        outline: 2px solid var(--theme-primary);
        outline-offset: 1px;
      }
    }
    .page-input {
      border-color: var(--theme-primary);
      background: var(--theme-surface);
      outline: none;
      appearance: textfield;
      &::-webkit-inner-spin-button,
      &::-webkit-outer-spin-button {
        appearance: none;
        margin: 0;
      }
    }
    .of {
      color: var(--ink-muted);
      white-space: nowrap;
    }
    .arrow {
      display: grid;
      place-items: center;
      width: 2rem;
      height: 2rem;
      padding: 0;
      border: 1px solid var(--divider);
      border-radius: 0.5rem;
      background: var(--theme-surface);
      color: var(--ink);
      cursor: pointer;
      transition: background-color var(--duration-fast) var(--ease-out);
      &:hover:not(:disabled) {
        background: var(--hover-bg);
      }
      &:disabled {
        cursor: default;
        opacity: 0.35;
      }
      &:focus-visible {
        outline: 2px solid var(--theme-primary);
        outline-offset: 2px;
      }
      svg {
        width: 1rem;
        height: 1rem;
        fill: none;
        stroke: currentColor;
        stroke-width: 1.75;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .arrow {
        transition: none;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Pager {
  /** The page on screen, from 0. */
  readonly page = input.required<number>();
  readonly pageSize = input.required<number>();
  /** How many items there are in all. */
  readonly total = input.required<number>();
  readonly noun = input('tasks');

  readonly pageChange = output<number>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  /** Whether the page number is a box to type a page into. */
  protected readonly editing = signal(false);

  protected edit(): void {
    this.editing.set(true);
    afterNextRender(
      () => {
        const input = this.host.querySelector<HTMLInputElement>('.page-input');
        input?.focus();
        input?.select();
      },
      { injector: this.injector },
    );
  }

  /**
   * Goes to the typed page, kept between the first and the last; anything else is ignored.
   * Enter hands focus back to the page number; clicking away leaves it where it went.
   */
  protected go(value: string, refocus = false): void {
    if (!this.editing()) return;
    this.editing.set(false);
    const typed = Math.round(Number(value));
    if (refocus) this.focusCurrent();
    if (!value.trim() || !Number.isFinite(typed)) return;
    const target = Math.min(Math.max(typed, 1), this.pages()) - 1;
    if (target !== this.page()) this.pageChange.emit(target);
  }

  protected cancel(event: Event): void {
    event.stopPropagation();
    this.editing.set(false);
    this.focusCurrent();
  }

  private focusCurrent(): void {
    afterNextRender(() => this.host.querySelector<HTMLButtonElement>('.current')?.focus(), {
      injector: this.injector,
    });
  }

  /**
   * The page number and its box share one width, room for the last page's digits, so clicking
   * the number doesn't move anything.
   */
  protected readonly numberWidth = computed(
    () => `max(1.5rem, calc(${String(this.pages()).length}ch + 0.6rem + 2px))`,
  );

  protected readonly pages = computed(() =>
    Math.max(Math.ceil(this.total() / Math.max(this.pageSize(), 1)), 1),
  );
  /** The first and last item on the page, counted from 1, for screen readers. */
  protected readonly first = computed(() => (this.total() ? this.page() * this.pageSize() + 1 : 0));
  protected readonly last = computed(() =>
    Math.min((this.page() + 1) * this.pageSize(), this.total()),
  );
}

/** The page to show: `page`, pulled back when the list shrank under it. */
export function clampPage(page: number, total: number, pageSize: number): number {
  const pages = Math.max(Math.ceil(total / Math.max(pageSize, 1)), 1);
  return Math.min(Math.max(page, 0), pages - 1);
}
