import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

/**
 * "Showing 10 of 50 tasks · Show more", under a list that shows only part of its items. Hidden
 * when everything is already shown.
 */
@Component({
  selector: 'app-show-more',
  host: { '[style.display]': 'remaining() > 0 ? null : "none"' },
  template: `
    <p class="count" aria-live="polite">Showing {{ shown() }} of {{ total() }} {{ noun() }}</p>
    <button type="button" class="more" (click)="more.emit()">
      Show {{ next() }} more
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg>
    </button>
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem 0.75rem;
      margin-top: 0.75rem;
    }
    .count {
      margin: 0;
      color: var(--ink-muted);
      font-size: var(--text-sm);
      font-variant-numeric: tabular-nums;
    }
    .more {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.25rem;
      min-height: var(--btn-sm-height);
      padding: 0 var(--btn-sm-padding-x);
      border: 1px solid var(--field-border);
      border-radius: var(--btn-radius);
      background: var(--theme-surface);
      color: var(--ink);
      font: inherit;
      font-size: var(--btn-sm-font-size);
      font-weight: var(--btn-weight);
      cursor: pointer;
      &:hover {
        background: var(--hover-bg);
      }
      &:focus-visible {
        outline: 2px solid var(--theme-primary);
        outline-offset: 2px;
      }
      svg {
        width: 0.875rem;
        height: 0.875rem;
        fill: none;
        stroke: currentColor;
        stroke-width: 1.75;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShowMore {
  /** How many items are on screen. */
  readonly shown = input.required<number>();
  /** How many there are in all. */
  readonly total = input.required<number>();
  /** How many one "Show more" adds. */
  readonly step = input.required<number>();
  readonly noun = input('tasks');

  readonly more = output<void>();

  protected readonly remaining = computed(() => Math.max(this.total() - this.shown(), 0));
  protected readonly next = computed(() => Math.min(this.step(), this.remaining()));
}
