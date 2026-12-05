import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { DailyStreakStore } from '../shared/state/daily-streak.store';
import { HpPetNameStore } from './hp-pet-name.store';
import { HpPetSilhouette } from './hp-pet-silhouette';
import { hpPetProgress } from './hp-pet-stage';

const STORAGE_KEY = 'hp-pet';
/** Room kept between the pet and the edges of the window, in px. */
const EDGE = 12;
/** How far an arrow key moves it, in px. */
const KEY_STEP = 24;
/** A press that moves less than this, in px, is a click: it opens the Habit points page. */
const CLICK_SLOP = 5;
/** How long today's HP shows after the page loads, in ms. */
const HP_BADGE_MS = 3000;
/** Whether the badge already showed since the page loaded; a page reload resets it. */
let hpBadgeSeen = false;

/** Where the user left it (px from the bottom-right corner) and whether it is hidden. */
interface PetState {
  right: number;
  bottom: number;
  hidden: boolean;
}

const DEFAULT_STATE: PetState = { right: 20, bottom: 20, hidden: false };

/**
 * The HP Pet, floating in the lower right of every signed-in page. Drag it anywhere (or focus
 * it and use the arrow keys); a click (or Enter) opens the Habit points page; the × hides it to a small tab at the right edge that brings it
 * back. Where it sits and whether it's hidden are remembered on this device. It shows the GIF of
 * its stage (see hp-pet-stage.ts). It appears once there's enough HP to adopt it: until the
 * user names it, it's a mystery silhouette whose badge says it's ready to adopt.
 */
@Component({
  selector: 'app-hp-pet-float',
  imports: [HpPetSilhouette],
  template: `
    @if (state().hidden) {
      <button type="button" class="show-tab" aria-label="Show HP Pet" (click)="setHidden(false)">
        <app-hp-pet-silhouette />
      </button>
    } @else {
      <div
        class="pet"
        [class.dragging]="dragging()"
        [style.right.px]="state().right"
        [style.bottom.px]="state().bottom"
      >
        <button type="button" class="hide" aria-label="Hide HP Pet" (click)="setHidden(true)">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7" /></svg>
        </button>
        <div
          class="body"
          role="link"
          tabindex="0"
          [attr.aria-label]="label()"
          (pointerdown)="startDrag($event)"
          (keydown)="moveByKey($event)"
        >
          @if (mystery() || !gif() || gifFailed() === gif()) {
            <app-hp-pet-silhouette class="fallback" />
          } @else {
            <img [src]="gif()!" alt="" draggable="false" (error)="gifFailed.set(gif() ?? null)" />
          }
          <span class="hp" [class.shown]="hpShown()" aria-hidden="true">{{ level() }}</span>
        </div>
      </div>
    }
  `,
  host: { '(window:resize)': 'keepInView()' },
  styles: `
    .pet {
      position: fixed;
      z-index: 90;
      user-select: none;
      touch-action: none;
    }
    .body {
      position: relative;
      display: grid;
      justify-items: center;
      cursor: grab;
      border-radius: 0.75rem;
      &:focus-visible {
        outline: 2px solid var(--theme-primary);
        outline-offset: 4px;
      }
    }
    .dragging .body {
      cursor: grabbing;
    }
    img,
    .fallback {
      display: block;
      width: 10rem;
      height: 10rem;
      object-fit: contain;
      filter: drop-shadow(0 4px 10px rgb(0 0 0 / 18%));
      pointer-events: none;
    }
    /* Stands in for a stage GIF that fails to load. */
    .fallback {
      width: 5rem;
      height: 4rem;
      margin-top: 1.5rem;
    }
    /* The pet's level, below it: its stage and HP toward the next one. It shows for a
       moment after the page loads, then fades, and comes back while the pet is hovered. */
    .hp {
      /* Above the pet image, whose drop-shadow filter would otherwise paint over it. */
      position: relative;
      z-index: 1;
      display: inline-flex;
      align-items: center;
      height: 1.375rem;
      line-height: 1;
      margin-top: 0.25rem;
      transform: translateY(-0.25rem);
      /* The GIFs carry empty space around the pet: pull the badge up to sit just under it. */
      img + & {
        margin-top: -1.75rem;
      }
      opacity: 0;
      pointer-events: none;
      transition:
        opacity var(--duration-slow) var(--ease-out),
        transform var(--duration-slow) var(--ease-out);
      padding: 0 0.625rem;
      border-radius: 999px;
      background: var(--theme-primary);
      color: var(--on-primary);
      font-size: var(--text-xs);
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .hp.shown,
    .pet:hover .hp,
    .body:focus-visible .hp,
    .dragging .hp {
      opacity: 1;
      transform: none;
    }
    @media (prefers-reduced-motion: reduce) {
      .hp {
        transition: none;
      }
    }
    button {
      font: inherit;
      cursor: pointer;
      &:focus-visible {
        outline: 2px solid var(--theme-primary);
        outline-offset: 2px;
      }
    }
    /* Shows on hover or keyboard focus, so it stays out of the way. */
    .hide {
      position: absolute;
      /* The GIFs have empty space around the pet: sit near its top-right, not the box corner. */
      top: 2.25rem;
      right: 1.25rem;
      z-index: 1;
      display: grid;
      place-items: center;
      width: 1.5rem;
      height: 1.5rem;
      padding: 0;
      border: 1px solid var(--divider);
      border-radius: 50%;
      background: var(--theme-surface);
      color: var(--ink-muted);
      box-shadow: var(--elevation-1);
      opacity: 0;
      transition: opacity var(--duration-fast) var(--ease-out);
      svg {
        width: 0.75rem;
        height: 0.75rem;
        fill: none;
        stroke: currentColor;
        stroke-width: 1.75;
        stroke-linecap: round;
      }
      &:hover {
        color: var(--ink);
      }
    }
    .pet:hover .hide,
    .pet:focus-within .hide {
      opacity: 1;
    }
    @media (hover: none) {
      .hide {
        opacity: 1;
      }
    }
    /* Hidden: a small tab on the right edge brings the pet back. */
    .show-tab {
      position: fixed;
      right: 0;
      bottom: 1.25rem;
      z-index: 90;
      display: grid;
      place-items: center;
      width: 2rem;
      height: 2.5rem;
      padding: 0;
      border: 1px solid var(--divider);
      border-right: 0;
      border-radius: 0.5rem 0 0 0.5rem;
      background: var(--theme-surface);
      box-shadow: var(--elevation-1);
      app-hp-pet-silhouette {
        width: 1.25rem;
        height: 1rem;
      }
      &:hover {
        width: 2.5rem;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HpPetFloat {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly hp = inject(DailyStreakStore);
  private readonly router = inject(Router);
  private readonly names = inject(HpPetNameStore);

  /** The pet's stage from all the HP earned: mystery, baby, teen or adult. */
  protected readonly pet = computed(() => hpPetProgress(this.hp.streak()?.totalPoints ?? 0));
  /** Not adopted (named) yet: a silhouette, and its badge invites the user to adopt it. */
  protected readonly mystery = computed(() => !this.names.adopted());
  protected readonly gif = computed(() => this.pet().stage.gif);
  /** The GIF that failed to load, if any; a silhouette stands in for it. */
  protected readonly gifFailed = signal<string | null>(null);
  protected readonly state = signal<PetState>(loadState());
  protected readonly dragging = signal(false);

  protected readonly pointsToday = computed(() => this.hp.streak()?.pointsToday ?? 0);
  protected readonly quota = computed(() => this.hp.streak()?.dailyQuota ?? 5);
  /** The name the user gave it; adopted pets always have one. */
  private readonly petName = computed(() => this.names.name() ?? 'HP Pet');
  /** Like a level: "Mochi · 16/25 HP", the HP earned out of what the next stage needs. */
  protected readonly level = computed(() => {
    if (this.mystery()) return 'HP Pet is ready to adopt!';
    const { next } = this.pet();
    const total = Math.max(0, Math.floor(this.hp.streak()?.totalPoints ?? 0));
    const name = this.petName();
    return next ? `${name} · ${total}/${next.minHp} HP` : `${name} · ${total} HP`;
  });
  protected readonly label = computed(() => {
    if (this.mystery()) return 'HP Pet is ready to adopt: open the Habit points page to name it';
    const { stage, next, hpToNext } = this.pet();
    const growth = next ? `, ${hpToNext} HP to ${next.name.toLowerCase()}` : ', fully grown';
    return (
      `${this.petName()}, your HP Pet (${stage.name.toLowerCase()}${growth}): ` +
      `${this.pointsToday()} of ${this.quota()} habit points today`
    );
  });

  private drag: { pointerId: number; x: number; y: number; right: number; bottom: number } | null =
    null;

  /** Today's HP badge shows for a moment once the page loads, then only on hover or focus. */
  protected readonly hpShown = signal(!hpBadgeSeen);
  private readonly hpTimer = hpBadgeSeen
    ? undefined
    : setTimeout(() => this.hpShown.set(false), HP_BADGE_MS);

  constructor() {
    hpBadgeSeen = true;
    inject(DestroyRef).onDestroy(() => {
      this.stopListening();
      clearTimeout(this.hpTimer);
    });
  }

  protected setHidden(hidden: boolean): void {
    this.update({ hidden });
    if (!hidden) setTimeout(() => this.keepInView());
  }

  protected startDrag(event: PointerEvent): void {
    if (event.button !== 0) return;
    event.preventDefault();
    const { right, bottom } = this.state();
    this.drag = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, right, bottom };
    this.dragging.set(true);
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onUp);
  }

  private readonly onMove = (event: PointerEvent): void => {
    if (!this.drag || event.pointerId !== this.drag.pointerId) return;
    this.moveTo(
      this.drag.right - (event.clientX - this.drag.x),
      this.drag.bottom - (event.clientY - this.drag.y),
      false,
    );
  };

  private readonly onUp = (event: PointerEvent): void => {
    if (!this.drag || event.pointerId !== this.drag.pointerId) return;
    const moved = Math.hypot(event.clientX - this.drag.x, event.clientY - this.drag.y);
    this.drag = null;
    this.dragging.set(false);
    this.stopListening();
    // Barely moved: a click, not a drag. It opens the Habit points page.
    if (event.type === 'pointerup' && moved < CLICK_SLOP) {
      this.openHp();
      return;
    }
    saveState(this.state());
  };

  private openHp(): void {
    void this.router.navigateByUrl('/streak');
  }

  protected moveByKey(event: KeyboardEvent): void {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.openHp();
      return;
    }
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [KEY_STEP, 0],
      ArrowRight: [-KEY_STEP, 0],
      ArrowUp: [0, KEY_STEP],
      ArrowDown: [0, -KEY_STEP],
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    const { right, bottom } = this.state();
    this.moveTo(right + move[0], bottom + move[1], true);
  }

  /** After a resize, pulls the pet back inside the window if it ended up outside. */
  protected keepInView(): void {
    const { right, bottom } = this.state();
    this.moveTo(right, bottom, true);
  }

  private moveTo(right: number, bottom: number, save: boolean): void {
    const pet = this.host.nativeElement.querySelector<HTMLElement>('.pet');
    const width = pet?.offsetWidth ?? 160;
    const height = pet?.offsetHeight ?? 160;
    const next = {
      right: clamp(right, EDGE, window.innerWidth - width - EDGE),
      bottom: clamp(bottom, EDGE, window.innerHeight - height - EDGE),
    };
    this.state.update((state) => ({ ...state, ...next }));
    if (save) saveState(this.state());
  }

  private update(changes: Partial<PetState>): void {
    this.state.update((state) => ({ ...state, ...changes }));
    saveState(this.state());
  }

  private stopListening(): void {
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointercancel', this.onUp);
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.round(Math.min(Math.max(value, min), Math.max(min, max)));
}

function loadState(): PetState {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<PetState>;
    if (!saved || typeof saved !== 'object') return { ...DEFAULT_STATE };
    return {
      right: typeof saved.right === 'number' ? saved.right : DEFAULT_STATE.right,
      bottom: typeof saved.bottom === 'number' ? saved.bottom : DEFAULT_STATE.bottom,
      hidden: saved.hidden === true,
    };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

function saveState(state: PetState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage full or blocked: the pet still works, it just won't remember.
  }
}
