import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

/**
 * "1–10 of 24 tasks  ‹ ›" under a list shown a page at a time. Hidden when everything fits on
 * one page. `page` counts from 0.
 */
@Component({
  selector: 'app-pager',
  host: { '[style.display]': 'pages() > 1 ? null : "none"' },
  template: `
    <p class="range" aria-live="polite">
      {{ first() }}–{{ last() }} of {{ total() }} {{ noun() }}
    </p>
    <nav class="arrows" [attr.aria-label]="noun() + ' pages'">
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
      @for (item of items(); track $index) {
        @if (item === null) {
          <span class="gap" aria-hidden="true">…</span>
        } @else {
          <button
            type="button"
            class="number"
            [class.current]="item === page()"
            [attr.aria-current]="item === page() ? 'page' : null"
            [attr.aria-label]="'Page ' + (item + 1)"
            (click)="item !== page() && pageChange.emit(item)"
          >
            {{ item + 1 }}
          </button>
        }
      }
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
      align-items: center;
      justify-content: flex-end;
      gap: 0.75rem;
      margin-top: 0.75rem;
    }
    .range {
      margin: 0;
      color: var(--ink-muted);
      font-size: var(--text-sm);
      font-variant-numeric: tabular-nums;
    }
    .arrows {
      display: flex;
      gap: 0.25rem;
    }
    .arrow,
    .number {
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
        color: var(--ink-muted);
        cursor: default;
        opacity: 0.45;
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
    .number {
      width: auto;
      min-width: 2rem;
      padding: 0 0.5rem;
      font: inherit;
      font-size: var(--text-sm);
      font-weight: 500;
      font-variant-numeric: tabular-nums;
      transition:
        background-color var(--duration-fast) var(--ease-out),
        color var(--duration-fast) var(--ease-out),
        border-color var(--duration-fast) var(--ease-out);
      &.current {
        border-color: var(--ink);
        background: var(--ink);
        color: var(--theme-surface);
        cursor: default;
        &:hover {
          background: var(--ink);
        }
      }
    }
    .gap {
      display: grid;
      place-items: center;
      width: 1.25rem;
      color: var(--ink-muted);
      font-size: var(--text-sm);
    }
    @media (prefers-reduced-motion: reduce) {
      .arrow,
      .number {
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

  protected readonly pages = computed(() =>
    Math.max(Math.ceil(this.total() / Math.max(this.pageSize(), 1)), 1),
  );
  protected readonly first = computed(() =>
    this.total() ? this.page() * this.pageSize() + 1 : 0,
  );
  /** Page numbers to show (from 0), null for a "…" gap: the first, the last, and the current one with its neighbours. */
  protected readonly items = computed<(number | null)[]>(() => {
    const pages = this.pages();
    const page = this.page();
    if (pages <= 7) return Array.from({ length: pages }, (_, i) => i);
    const start = Math.max(1, Math.min(page - 1, pages - 4));
    const end = Math.min(pages - 2, Math.max(page + 1, 3));
    const middle = Array.from({ length: end - start + 1 }, (_, i) => start + i);
    return [
      0,
      ...(start > 1 ? [null] : []),
      ...middle,
      ...(end < pages - 2 ? [null] : []),
      pages - 1,
    ];
  });
  protected readonly last = computed(() =>
    Math.min((this.page() + 1) * this.pageSize(), this.total()),
  );
}

/** The page to show: `page`, pulled back when the list shrank under it. */
export function clampPage(page: number, total: number, pageSize: number): number {
  const pages = Math.max(Math.ceil(total / Math.max(pageSize, 1)), 1);
  return Math.min(Math.max(page, 0), pages - 1);
}
