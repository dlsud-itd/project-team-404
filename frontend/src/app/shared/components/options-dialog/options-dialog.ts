import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

let nextId = 0;

/**
 * The frame of a filter, sort or view dialog: a title, the controls, and Cancel / Save. The
 * controls edit a draft; only Save applies it. Open it with OptionsDialogService, which also
 * makes Escape and a click outside count as Cancel.
 *
 * Content projected with the `dialogStart` attribute (e.g. "Clear all") sits at the start of the
 * footer, away from Save.
 */
@Component({
  selector: 'app-options-dialog',
  template: `
    <div class="frame" role="document">
      <header class="head">
        <h2 class="title" [id]="titleId">{{ title() }}</h2>
        <button type="button" class="close" aria-label="Close" (click)="cancelled.emit()">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>
        </button>
      </header>
      <div class="body">
        <ng-content />
      </div>
      <footer class="foot">
        <div class="start"><ng-content select="[dialogStart]" /></div>
        <button type="button" class="secondary" (click)="cancelled.emit()">Cancel</button>
        <button type="button" class="primary" [disabled]="!canSave()" (click)="saved.emit()">
          Save
        </button>
      </footer>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .frame {
      display: flex;
      flex-direction: column;
      box-sizing: border-box;
      width: min(28rem, calc(100vw - 2rem));
      max-height: min(40rem, calc(100dvh - 2rem));
      border-radius: 0.875rem;
      background: var(--theme-surface);
      color: var(--ink);
      box-shadow: var(--elevation-2);
      animation: options-dialog-in var(--duration-base) var(--ease-out);
    }
    @keyframes options-dialog-in {
      from {
        opacity: 0;
        transform: translateY(0.5rem) scale(0.98);
      }
    }
    .head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      padding: 1rem 1rem 0.75rem 1.25rem;
      border-bottom: 1px solid var(--divider);
    }
    .title {
      margin: 0;
      font-size: var(--text-lg);
      font-weight: 600;
    }
    .close {
      display: grid;
      place-items: center;
      width: 2rem;
      height: 2rem;
      border: 0;
      border-radius: 0.375rem;
      background: none;
      color: var(--ink-muted);
      cursor: pointer;
      &:hover {
        background: var(--hover-bg);
        color: var(--ink);
      }
      &:focus-visible {
        outline: 2px solid var(--theme-primary);
        outline-offset: 1px;
      }
      svg {
        width: 1rem;
        height: 1rem;
        fill: none;
        stroke: currentColor;
        stroke-width: 1.5;
        stroke-linecap: round;
      }
    }
    .body {
      flex: 1;
      min-height: 0;
      padding: 1rem 1.25rem;
      overflow-y: auto;
      overscroll-behavior: contain;
    }
    .foot {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.75rem 1.25rem 1rem;
      border-top: 1px solid var(--divider);
    }
    .start {
      flex: 1;
      min-width: 0;
    }
    .primary,
    .secondary {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-height: var(--btn-height);
      padding: 0 var(--btn-padding-x);
      border-radius: var(--btn-radius);
      font: inherit;
      font-size: var(--btn-font-size);
      font-weight: var(--btn-weight);
      cursor: pointer;
      &:focus-visible {
        outline: 2px solid var(--ink);
        outline-offset: 2px;
      }
    }
    .primary {
      border: 0;
      background: var(--theme-primary);
      color: var(--on-primary);
      &:disabled {
        cursor: not-allowed;
        opacity: 0.55;
      }
    }
    .secondary {
      border: 1px solid var(--field-border);
      background: var(--theme-surface);
      color: var(--ink);
      &:hover {
        background: var(--hover-bg);
      }
    }
    @media (max-width: 30rem) {
      .head {
        padding: 0.875rem 0.875rem 0.625rem 1rem;
      }
      .body {
        padding: 0.875rem 1rem;
      }
      .foot {
        flex-wrap: wrap;
        padding: 0.625rem 1rem 0.875rem;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OptionsDialog {
  readonly title = input.required<string>();
  /** False while the draft can't be applied, e.g. an impossible date range. */
  readonly canSave = input(true);
  readonly saved = output<void>();
  readonly cancelled = output<void>();

  /** For the dialog's aria-labelledby; see OptionsDialogService. */
  readonly titleId = `options-dialog-title-${nextId++}`;
}
