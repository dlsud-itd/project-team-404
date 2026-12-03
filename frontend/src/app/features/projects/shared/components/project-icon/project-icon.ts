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
  `,
  host: {
    '[style.color]': 'color() || null',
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
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectIcon {
  readonly icon = input<string | null | undefined>(null);
  readonly color = input<string | null | undefined>(null);

  protected readonly shape = computed(() => projectIconFor(this.icon()));
}
