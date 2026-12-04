import { CdkTrapFocus } from '@angular/cdk/a11y';
import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  type OnDestroy,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { DailyStreakStore } from '../shared/state/daily-streak.store';
import { HP_PET_NAME_MAX, HpPetNameStore } from './hp-pet-name.store';
import { HpPetSilhouette } from './hp-pet-silhouette';
import { hpPetProgress } from './hp-pet-stage';

/**
 * The popup that names the HP Pet. To adopt it, it shows the mystery silhouette; once the name
 * is saved the silhouette wiggles and bursts into the pet's GIF, and the popup says hello to it.
 * To rename it, it shows the pet and closes on save. Cancel, the × and Escape close it.
 */
@Component({
  selector: 'app-hp-pet-adopt-dialog',
  imports: [CdkTrapFocus, HpPetSilhouette],
  template: `
    <div class="backdrop"></div>
    <div
      class="dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hp-pet-dialog-title"
      cdkTrapFocus
    >
      <button type="button" class="close" aria-label="Close" (click)="closed.emit()">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7" /></svg>
      </button>

      <div class="stage" [class.revealing]="revealed()" aria-hidden="true">
        @if (showSilhouette()) {
          <app-hp-pet-silhouette class="silhouette" />
        }
        @if (gif() && (revealed() || mode() === 'rename')) {
          <img class="pet" [src]="gif()!" alt="" />
        }
        @if (revealed()) {
          <span class="burst"></span>
        }
      </div>

      @if (revealed()) {
        <h2 id="hp-pet-dialog-title" class="reveal-title">Say hi to {{ names.name() }}!</h2>
        <p class="hint">Your baby HP Pet. Keep earning HP to help it grow.</p>
        <div class="actions">
          <button type="button" class="primary done" (click)="closed.emit()">Done</button>
        </div>
      } @else {
        <h2 id="hp-pet-dialog-title">
          {{ mode() === 'adopt' ? 'Adopt your HP Pet' : 'Rename your HP Pet' }}
        </h2>
        <p class="hint">
          {{ mode() === 'adopt' ? 'Give it a name to find out who it is.' : 'Pick a new name.' }}
        </p>
        <form (submit)="save($event, nameInput)">
          <label class="visually-hidden" for="hp-pet-name">Pet name</label>
          <input
            #nameInput
            id="hp-pet-name"
            type="text"
            autocomplete="off"
            placeholder="Pet name"
            required
            [maxLength]="nameMax"
            [value]="names.name() ?? ''"
          />
          <div class="actions">
            <button type="button" class="secondary" (click)="closed.emit()">Cancel</button>
            <button type="submit" class="primary save">
              {{ mode() === 'adopt' ? 'Adopt' : 'Save' }}
            </button>
          </div>
        </form>
      }
    </div>
  `,
  host: { '(keydown.escape)': 'closed.emit()' },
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
      background: rgb(29 23 20 / 0.45);
    }
    .dialog {
      position: relative;
      box-sizing: border-box;
      width: min(24rem, 100%);
      padding: 1.5rem;
      border-radius: 1rem;
      background: var(--theme-surface);
      color: var(--ink);
      box-shadow: var(--elevation-2);
      text-align: center;
    }
    .close {
      position: absolute;
      top: 0.75rem;
      right: 0.75rem;
      display: grid;
      place-items: center;
      width: 2rem;
      height: 2rem;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: none;
      color: var(--ink-muted);
      cursor: pointer;
      svg {
        width: 1rem;
        height: 1rem;
        fill: none;
        stroke: currentColor;
        stroke-width: 1.75;
        stroke-linecap: round;
      }
      &:hover {
        background: var(--hover-bg);
        color: var(--ink);
      }
    }

    /* The pet's circle, the same as on the HP Pet card: a tint of the theme color. */
    .stage {
      position: relative;
      display: grid;
      place-items: center;
      width: 8rem;
      height: 8rem;
      margin: 0.5rem auto 1rem;
      border: 2px dashed color-mix(in srgb, var(--theme-primary) 40%, transparent);
      border-radius: 50%;
      background: color-mix(in srgb, var(--theme-primary) 8%, transparent);
      > * {
        grid-area: 1 / 1;
      }
    }
    .silhouette {
      width: 5rem;
      height: 4rem;
    }
    .pet {
      width: 100%;
      height: 100%;
      object-fit: contain;
    }

    /* The reveal: the silhouette wiggles and pops away, a ring bursts, the pet pops in. */
    .revealing {
      .silhouette {
        animation: wiggle-out 900ms var(--ease-out) forwards;
      }
      .pet {
        animation: pop-in 600ms 750ms cubic-bezier(0.34, 1.56, 0.64, 1) both;
      }
      .burst {
        width: 100%;
        height: 100%;
        border-radius: 50%;
        border: 3px solid var(--theme-primary);
        animation: burst 600ms 700ms var(--ease-out) both;
        pointer-events: none;
      }
    }
    @keyframes wiggle-out {
      0% {
        transform: rotate(0);
      }
      15% {
        transform: rotate(-10deg);
      }
      30% {
        transform: rotate(10deg);
      }
      45% {
        transform: rotate(-8deg);
      }
      60% {
        transform: rotate(8deg) scale(1.05);
      }
      80% {
        transform: scale(1.2);
        opacity: 1;
      }
      100% {
        transform: scale(0.2);
        opacity: 0;
      }
    }
    @keyframes pop-in {
      from {
        transform: scale(0.3);
        opacity: 0;
      }
      to {
        transform: scale(1);
        opacity: 1;
      }
    }
    @keyframes burst {
      from {
        transform: scale(0.4);
        opacity: 1;
      }
      to {
        transform: scale(1.35);
        opacity: 0;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .revealing .silhouette,
      .revealing .pet,
      .revealing .burst {
        animation: none;
      }
      .revealing .silhouette,
      .revealing .burst {
        display: none;
      }
    }

    h2 {
      margin: 0;
      font-size: var(--text-lg);
      font-weight: 650;
    }
    .reveal-title {
      animation: pop-in 400ms 1.2s var(--ease-out) both;
    }
    .hint {
      margin: 0.25rem 0 1rem;
      color: var(--ink-muted);
      font-size: var(--text-sm);
    }
    input {
      box-sizing: border-box;
      width: 100%;
      height: 2.5rem;
      padding: 0 0.75rem;
      border: 1px solid var(--field-border, var(--divider));
      border-radius: var(--btn-radius, 0.5rem);
      background: var(--theme-surface);
      color: var(--ink);
      font: inherit;
      text-align: center;
      &:focus-visible {
        outline: 2px solid var(--theme-primary);
        outline-offset: 1px;
      }
    }
    .actions {
      display: flex;
      justify-content: center;
      gap: 0.5rem;
      margin-top: 1rem;
    }
    .actions button {
      height: 2.5rem;
      padding: 0 1.125rem;
      border-radius: var(--btn-radius, 0.5rem);
      font: inherit;
      font-size: var(--btn-font-size, var(--text-sm));
      font-weight: 600;
      cursor: pointer;
    }
    .primary {
      border: 0;
      background: var(--theme-primary);
      color: var(--on-primary);
    }
    .secondary {
      border: 1px solid var(--divider);
      background: var(--theme-surface);
      color: var(--ink);
    }
    button:focus-visible {
      outline: 2px solid var(--theme-primary);
      outline-offset: 2px;
    }
    @media (prefers-reduced-motion: reduce) {
      .reveal-title {
        animation: none;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HpPetAdoptDialog implements OnDestroy {
  /** Adopt: name it for the first time and reveal it. Rename: change the name it has. */
  readonly mode = input<'adopt' | 'rename'>('adopt');
  readonly closed = output<void>();

  protected readonly names = inject(HpPetNameStore);
  private readonly hp = inject(DailyStreakStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  /** What had focus when the popup opened, so closing can hand it back. */
  private readonly opener = inject(DOCUMENT).activeElement as HTMLElement | null;

  protected readonly nameMax = HP_PET_NAME_MAX;
  protected readonly gif = computed(
    () => hpPetProgress(this.hp.streak()?.totalPoints ?? 0).stage.gif,
  );
  /** Set once the name is saved on adopting: plays the reveal. */
  protected readonly revealed = signal(false);
  /** The silhouette shows while adopting, and stays during the reveal to animate away. */
  protected readonly showSilhouette = computed(() => this.mode() === 'adopt' || !this.gif());

  constructor() {
    afterNextRender(() => this.host.querySelector<HTMLElement>('#hp-pet-name')?.focus());
  }

  protected save(event: Event, input: HTMLInputElement): void {
    event.preventDefault();
    if (!this.names.setName(input.value)) {
      input.focus();
      return;
    }
    if (this.mode() === 'rename') {
      this.closed.emit();
      return;
    }
    this.revealed.set(true);
    // The form is gone: move focus to Done once it renders.
    setTimeout(() => this.host.querySelector<HTMLElement>('.done')?.focus());
  }

  ngOnDestroy(): void {
    this.opener?.focus();
  }
}
