import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * The HP Pet before it's adopted: a hamster's dark outline with a question mark, so the user
 * knows something is coming without seeing what. Also stands in for a stage GIF that fails to
 * load. Size it with width and height on the host.
 */
@Component({
  selector: 'app-hp-pet-silhouette',
  template: `
    <svg viewBox="0 0 80 64" aria-hidden="true" focusable="false">
      <g class="shape">
        <!-- Ears, then the round body with the head, then two little feet. -->
        <circle cx="25" cy="17" r="8" />
        <circle cx="53" cy="15" r="8" />
        <ellipse cx="40" cy="38" rx="31" ry="22" />
        <ellipse cx="25" cy="58" rx="7" ry="4" />
        <ellipse cx="52" cy="58" rx="7" ry="4" />
      </g>
      <text class="mark" x="40" y="47" text-anchor="middle">?</text>
    </svg>
  `,
  styles: `
    :host {
      display: inline-block;
    }
    svg {
      display: block;
      width: 100%;
      height: 100%;
    }
    .shape {
      fill: color-mix(in srgb, var(--ink) 78%, transparent);
    }
    .mark {
      fill: var(--theme-surface);
      font-family: inherit;
      font-size: 26px;
      font-weight: 700;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HpPetSilhouette {}
