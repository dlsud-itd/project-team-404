import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * The HabitFlow mark: a checkmark whose stroke curls into a loop and flows on, for a habit that
 * is done today and comes round again tomorrow. Drawn in the theme color, so it follows the
 * theme and dark mode.
 *
 * With `loading`, it draws itself along the stroke, holds, fades and starts again: use it as a
 * loading indicator together with a `label`, which screen readers announce. Add the
 * `page-loader` class (and `small` in a smaller section) to centre it where content will load.
 */
@Component({
  selector: 'app-logo',
  template: `
    <svg viewBox="1.5 1.5 27 21.5" aria-hidden="true">
      <path
        pathLength="1"
        d="M3.5 15 L9.5 21 L19 11.5 C21.5 9 22 5 19 4 C16 3 13.5 6 15.5 9 C17.5 12 23 12 27 7"
      />
    </svg>
    @if (label()) {
      <span class="visually-hidden">{{ label() }}</span>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      width: 2rem;
      height: 2rem;
      color: var(--theme-primary);
    }

    /* A page's loading state: the mark centred where the content will appear. */
    :host(.page-loader) {
      display: flex;
      width: 2.75rem;
      height: 2.75rem;
      margin: 2.5rem auto;
      /* Quick loads finish before it shows, so switching sections doesn't flash it. */
      animation: logo-appear 0.2s ease-out 0.15s both;
    }

    @keyframes logo-appear {
      from {
        opacity: 0;
      }
    }

    :host(.page-loader.small) {
      width: 1.75rem;
      height: 1.75rem;
      margin: 1rem auto;
    }

    svg {
      width: 100%;
      height: 100%;
      overflow: visible;
    }

    path {
      fill: none;
      stroke: currentColor;
      stroke-width: 2.6;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    :host(.loading) path {
      stroke-dasharray: 1;
      animation: logo-draw 1.8s var(--ease-out, ease-out) infinite;
    }

    @keyframes logo-draw {
      0% {
        stroke-dashoffset: 1;
        opacity: 1;
      }
      55%,
      80% {
        stroke-dashoffset: 0;
        opacity: 1;
      }
      100% {
        stroke-dashoffset: 0;
        opacity: 0;
      }
    }

    /* No drawing for reduced motion: the whole mark just breathes. */
    @media (prefers-reduced-motion: reduce) {
      :host(.loading) path {
        stroke-dasharray: none;
        animation: logo-breathe 2.4s ease-in-out infinite;
      }
    }

    @keyframes logo-breathe {
      50% {
        opacity: 0.45;
      }
    }
  `,
  host: {
    '[class.loading]': 'loading()',
    '[attr.role]': "loading() ? 'status' : null",
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Logo {
  /** Draw the mark over and over, as a loading indicator. */
  readonly loading = input(false);
  /** What screen readers hear, e.g. "Loading your tasks…". */
  readonly label = input('');
}
