import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { projectIconFor } from '../../project-appearance';

/**
 * A project's icon drawn in the project's color, with a light fill of the same color. Projects
 * without an icon get the folder; projects without a color are drawn in the muted ink color.
 */
@Component({
  selector: 'app-project-icon',
  template: `
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path [attr.d]="shape().d" />
    </svg>
    @if (tooltip(); as label) {
      <span class="tooltip">{{ label }}</span>
    }
  `,
  host: {
    '[style.color]': 'color() || null',
    '[class.has-tooltip]': 'tooltip() !== null',
  },
  styles: `
    :host {
      display: inline-grid;
      flex: 0 0 auto;
      place-items: center;
      width: 1rem;
      height: 1rem;
      color: var(--ink-muted);
    }
    svg {
      width: 100%;
      height: 100%;
      fill: none;
      stroke: currentColor;
      stroke-linecap: round;
      stroke-linejoin: round;
      stroke-width: 1.5;
    }
    :host(.has-tooltip) {
      position: relative;
      justify-self: end;
      width: 2.25rem;
      height: 2.25rem;
      margin-right: 1.125rem;
      border-radius: 999px;
      cursor: default;
      transition: background-color var(--duration-fast) var(--ease-out);
    }
    :host(.has-tooltip:hover) {
      background: var(--active-bg);
    }
    :host(.has-tooltip) svg {
      width: 1.25rem;
      height: 1.25rem;
    }
    .tooltip {
      position: absolute;
      left: 50%;
      bottom: calc(100% + 0.5rem);
      z-index: 5;
      width: max-content;
      max-width: 14rem;
      padding: 0.3125rem 0.625rem;
      border: 1px solid var(--divider);
      border-radius: 0.5rem;
      background: var(--theme-surface);
      box-shadow: var(--elevation-2);
      color: var(--ink);
      font-size: var(--text-xs);
      font-weight: 600;
      line-height: 1.35;
      overflow-wrap: anywhere;
      white-space: normal;
      text-align: center;
      opacity: 0;
      pointer-events: none;
      transform: translate(-50%, 0.25rem) scale(0.96);
      transform-origin: 50% 100%;
      transition:
        opacity var(--duration-fast) var(--ease-out),
        transform var(--duration-fast) var(--ease-out);
    }
    .tooltip::after {
      position: absolute;
      top: 100%;
      left: 50%;
      width: 0.5rem;
      height: 0.5rem;
      border-right: 1px solid var(--divider);
      border-bottom: 1px solid var(--divider);
      background: var(--theme-surface);
      content: '';
      transform: translate(-50%, -50%) rotate(45deg);
    }
    :host(.has-tooltip:hover) .tooltip,
    :host-context(.task:focus-within).has-tooltip .tooltip {
      opacity: 1;
      transform: translate(-50%, 0) scale(1);
    }
    @media (prefers-reduced-motion: reduce) {
      :host(.has-tooltip),
      .tooltip {
        transition: none;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectIcon {
  readonly icon = input<string | null | undefined>(null);
  readonly color = input<string | null | undefined>(null);
  readonly tooltip = input<string | null>(null);

  protected readonly shape = computed(() => projectIconFor(this.icon()));
}
