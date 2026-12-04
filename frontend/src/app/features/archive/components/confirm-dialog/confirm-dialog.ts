import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  type ElementRef,
  afterNextRender,
  effect,
  inject,
  input,
  output,
  untracked,
  viewChild,
} from '@angular/core';
import { ModalUrlService } from '../../../../shared/services/modal-url.service';

/**
 * A yes/no question for a destructive action, such as "Delete permanently". The parent shows
 * it, runs the action while `busy` is true, and closes it. Escape and the backdrop cancel.
 */
@Component({
  selector: 'app-confirm-dialog',
  host: { '(document:keydown.escape)': 'cancel()' },
  template: `
    <div class="backdrop" (click)="cancel()"></div>
    <div
      class="dialog"
      [class.primary]="tone() === 'primary'"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-message"
    >
      <div class="body">
        <div class="header">
          <span class="badge" aria-hidden="true">
            @if (tone() === 'primary') {
              <svg viewBox="0 0 24 24">
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                <path d="M3 3v5h5" />
              </svg>
            } @else {
              <svg viewBox="0 0 24 24">
                <path d="M12 9v4m0 4h.01" />
                <path
                  d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"
                />
              </svg>
            }
          </span>
          <h2 id="confirm-dialog-title">{{ title() }}</h2>
          <button
            type="button"
            class="close"
            aria-label="Close dialog"
            [disabled]="busy()"
            (click)="cancel()"
          >
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M4 4l8 8M12 4l-8 8" />
            </svg>
          </button>
        </div>

        <p id="confirm-dialog-message" class="message">
          @if (message()) {
            {{ message() }}
          } @else {
            <ng-content />
          }
        </p>

        @if (error(); as text) {
          <p class="error" role="alert">{{ text }}</p>
        }
      </div>

      <div class="actions">
        <button #cancelButton type="button" class="cancel" [disabled]="busy()" (click)="cancel()">
          Cancel
        </button>
        <button type="button" class="confirm" [disabled]="busy()" (click)="confirm()">
          @if (tone() === 'danger') {
            <svg class="btn-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
              <path d="M10 11v6M14 11v6" />
            </svg>
          }
          {{ busy() ? busyLabel() : confirmLabel() }}
        </button>
      </div>
    </div>
  `,
  styles: `
    :host {
      position: fixed;
      inset: 0;
      z-index: 100;
      display: grid;
      place-items: center;
      padding: 1rem;
    }
    .backdrop {
      position: absolute;
      inset: 0;
      background: rgb(10 12 16 / 0.62);
      backdrop-filter: blur(5px);
      animation: confirm-backdrop-in var(--duration-fast) var(--ease-out);
    }
    .dialog {
      position: relative;
      width: min(28rem, 100%);
      border: 1px solid color-mix(in srgb, var(--theme-text) 12%, transparent);
      border-radius: 1rem;
      background: var(--theme-surface);
      color: var(--theme-text);
      box-shadow:
        0 24px 48px -12px rgb(0 0 0 / 0.45),
        0 0 0 1px color-mix(in srgb, var(--theme-text) 5%, transparent);
      overflow: hidden;
      animation: confirm-dialog-in var(--duration-base) var(--ease-out);
    }
    .body {
      padding: 1.5rem 1.5rem 1.375rem;
    }
    .header {
      display: flex;
      align-items: center;
      gap: 0.875rem;
    }
    .badge {
      flex: none;
      display: grid;
      place-items: center;
      width: 2.375rem;
      height: 2.375rem;
      border: 1px solid color-mix(in srgb, var(--error) 28%, transparent);
      border-radius: 50%;
      background: color-mix(in srgb, var(--error) 12%, transparent);
      box-shadow: 0 0 0 4px color-mix(in srgb, var(--error) 6%, transparent);
      color: var(--error);

      svg {
        width: 1.15rem;
        height: 1.15rem;
        fill: none;
        stroke: currentColor;
        stroke-width: 1.9;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
    }
    h2 {
      flex: 1;
      min-width: 0;
      margin: 0;
      font-size: var(--text-lg);
      font-weight: 700;
      line-height: 1.3;
      letter-spacing: -0.015em;
      overflow-wrap: anywhere;
    }
    .message {
      margin: 0.9375rem 0 0;
      color: var(--ink-muted);
      font-size: var(--text-base);
      line-height: 1.6;
    }
    .close {
      flex: none;
      display: grid;
      place-items: center;
      align-self: flex-start;
      width: 2rem;
      height: 2rem;
      min-height: 0;
      margin: -0.25rem -0.375rem 0 0;
      padding: 0;
      border: 0;
      border-radius: 0.5rem;
      background: transparent;
      color: var(--ink-muted);
      cursor: pointer;
      transition:
        background-color var(--duration-fast) var(--ease-out),
        color var(--duration-fast) var(--ease-out);

      svg {
        width: 0.95rem;
        height: 0.95rem;
        fill: none;
        stroke: currentColor;
        stroke-width: 1.85;
        stroke-linecap: round;
      }

      &:hover:not(:disabled) {
        background: var(--hover-bg);
        color: var(--theme-text);
      }
    }
    .error {
      margin: 1rem 0 0;
      padding: 0.625rem 0.75rem;
      border: 1px solid color-mix(in srgb, var(--error) 30%, transparent);
      border-radius: 0.5rem;
      background: color-mix(in srgb, var(--error) 10%, var(--theme-surface));
      color: var(--error);
      font-size: var(--text-sm);
      line-height: 1.45;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 0.625rem;
      padding: 0.9375rem 1.5rem;
      border-top: 1px solid var(--divider);
      background: color-mix(in srgb, var(--theme-text) 3%, var(--theme-surface));
    }
    .cancel,
    .confirm {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.4375rem;
      min-height: var(--btn-height);
      padding: 0 1.0625rem;
      border-radius: var(--btn-radius);
      font: inherit;
      font-size: var(--btn-font-size);
      font-weight: var(--btn-weight);
      cursor: pointer;
      transition:
        background-color var(--duration-fast) var(--ease-out),
        border-color var(--duration-fast) var(--ease-out),
        filter var(--duration-fast) var(--ease-out),
        transform var(--duration-fast) var(--ease-out);

      &:disabled {
        cursor: progress;
        opacity: 0.65;
      }
      &:focus-visible {
        outline: 2px solid var(--theme-primary);
        outline-offset: 2px;
      }
      &:active:not(:disabled) {
        transform: translateY(1px);
      }
    }
    .btn-icon {
      width: 0.95rem;
      height: 0.95rem;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .cancel {
      border: 1px solid color-mix(in srgb, var(--theme-text) 14%, transparent);
      background: transparent;
      color: var(--theme-text);

      &:hover:not(:disabled) {
        background: var(--hover-bg);
      }
    }
    .confirm {
      border: 1px solid var(--error);
      background: var(--error);
      color: var(--theme-surface);
      box-shadow: 0 2px 8px color-mix(in srgb, var(--error) 30%, transparent);

      &:hover:not(:disabled) {
        filter: brightness(1.08);
      }
    }
    .dialog.primary .badge {
      border-color: color-mix(in srgb, var(--theme-primary) 28%, transparent);
      background: color-mix(in srgb, var(--theme-primary) 12%, transparent);
      box-shadow: 0 0 0 4px color-mix(in srgb, var(--theme-primary) 6%, transparent);
      color: var(--theme-primary);
    }
    .dialog.primary .confirm {
      border-color: var(--theme-primary);
      background: var(--theme-primary);
      color: var(--on-primary);
      box-shadow: 0 2px 8px color-mix(in srgb, var(--theme-primary) 30%, transparent);
    }
    .close:focus-visible {
      outline: 2px solid var(--theme-primary);
      outline-offset: 2px;
    }

    @keyframes confirm-backdrop-in {
      from {
        opacity: 0;
      }
      to {
        opacity: 1;
      }
    }
    @keyframes confirm-dialog-in {
      from {
        opacity: 0;
        transform: translateY(8px) scale(0.97);
      }
      to {
        opacity: 1;
        transform: translateY(0) scale(1);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .backdrop,
      .dialog {
        animation: none;
      }
    }
    @media (max-width: 30rem) {
      .body {
        padding: 1.25rem 1.25rem 1.125rem;
      }
      .actions {
        padding: 0.875rem 1.25rem;
      }
      .cancel,
      .confirm {
        flex: 1 1 0;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfirmDialog {
  readonly title = input.required<string>();
  readonly message = input('');
  readonly confirmLabel = input('Delete');
  readonly busyLabel = input('Deleting…');
  readonly tone = input<'danger' | 'primary'>('danger');
  /** True while the action runs; blocks both buttons and Escape. */
  readonly busy = input(false);
  readonly error = input<string | null>(null);

  readonly confirmed = output<void>();
  readonly cancelled = output<void>();

  private readonly cancelButton = viewChild.required<ElementRef<HTMLButtonElement>>('cancelButton');
  private readonly modalUrl = inject(ModalUrlService);

  constructor() {
    // Start on the safe choice.
    afterNextRender(() => this.cancelButton().nativeElement.focus());
    this.modalUrl.open({ modal: 'confirm' });
    let urlWasOpen = false;
    effect(() => {
      const urlOpen = this.modalUrl.state()?.modal === 'confirm';
      untracked(() => {
        if (!urlOpen && urlWasOpen) this.cancel();
        urlWasOpen = urlOpen;
      });
    });
    inject(DestroyRef).onDestroy(() => this.modalUrl.close('confirm'));
  }

  protected confirm(): void {
    if (!this.busy()) this.confirmed.emit();
  }

  protected cancel(): void {
    if (!this.busy()) this.cancelled.emit();
  }
}
