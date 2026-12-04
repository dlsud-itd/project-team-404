import { ChangeDetectionStrategy, Component, output } from '@angular/core';

/**
 * Two small arrows on the favorites list's bottom edge, nudging down: more favorites are below.
 * Takes no space of its own (it sits in the room the scrolling list leaves under itself), so
 * nothing moves when it appears or goes. Clicking it scrolls the list by a row.
 */
@Component({
  selector: 'app-favorites-more-hint',
  template: `
    <button
      type="button"
      aria-label="Show more favorite projects"
      title="More favorites"
      (click)="pressed.emit()"
    >
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d="m4 3.5 4 4 4-4" />
        <path d="m4 8.5 4 4 4-4" />
      </svg>
    </button>
  `,
  styles: `
    :host {
      position: relative;
      display: block;
      height: 0;
    }
    button {
      position: absolute;
      /* Fills the room left under the scrolling list, clear of the calendar's line. */
      bottom: 0;
      left: 50%;
      z-index: 1;
      display: grid;
      place-items: center;
      width: 1.5rem;
      height: 1.25rem;
      padding: 0;
      border: 0;
      border-radius: 0.375rem;
      background: transparent;
      color: var(--ink-muted);
      cursor: pointer;
      transform: translateX(-50%);
      &:hover {
        color: var(--ink);
      }
      &:focus-visible {
        outline: 2px solid var(--theme-primary);
        outline-offset: 1px;
      }
    }
    svg {
      width: 0.875rem;
      height: 0.875rem;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.75;
      stroke-linecap: round;
      stroke-linejoin: round;
      opacity: 0.5;
      animation: nudge 1.6s var(--ease-out) infinite;
    }
    @keyframes nudge {
      0%,
      100% {
        transform: translateY(-1px);
        opacity: 0.35;
      }
      50% {
        transform: translateY(2px);
        opacity: 0.6;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      svg {
        animation: none;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FavoritesMoreHint {
  /** The arrows were clicked: scroll the list on. */
  readonly pressed = output<void>();
}
