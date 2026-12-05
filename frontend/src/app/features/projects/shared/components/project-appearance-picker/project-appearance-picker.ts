import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  type OnInit,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  PROJECT_COLORS,
  searchProjectIcons,
  type ProjectColorOption,
} from '../../project-appearance';
import { ProjectIcon } from '../project-icon/project-icon';

/**
 * Whether the intro hint has been shown since the page loaded. It lives in the module, so it
 * resets only when the browser reloads the app: the hint shows on the first New project popup
 * after each reload, and not again until the next one.
 */
let introHintSeen = false;

/** Fixed-panel position: a top or a bottom edge (in px from the viewport), plus left. */
interface Placement {
  top?: number;
  bottom?: number;
  left: number;
  maxHeight: number;
}

/**
 * The icon button at the start of a project's Name field. It opens a panel with an icon search,
 * the icon grid and the color grid; picking either applies it at once and keeps the panel open.
 */
@Component({
  selector: 'app-project-appearance-picker',
  imports: [ProjectIcon],
  template: `
    <button
      #trigger
      type="button"
      class="trigger"
      [class.pulse]="introShown() && !open()"
      aria-haspopup="dialog"
      [attr.aria-expanded]="open()"
      aria-controls="project-appearance-panel"
      aria-label="Choose an icon and color"
      aria-describedby="project-appearance-hint"
      (click)="toggle()"
    >
      <app-project-icon [icon]="icon()" [color]="color()" />
    </button>
    <!-- A short hint that the icon can be changed: on hover or keyboard focus, and for a few
         seconds after the picker appears when introHint is set. -->
    <span
      id="project-appearance-hint"
      class="hint"
      role="tooltip"
      [class.shown]="introShown() && !open()"
    >
      Click to change the icon and color
    </span>

    @if (open()) {
      <div
        id="project-appearance-panel"
        class="panel"
        [style.top.px]="placement().top ?? null"
        [style.bottom.px]="placement().bottom ?? null"
        [style.left.px]="placement().left"
        [style.max-height.px]="placement().maxHeight"
        role="dialog"
        aria-label="Project icon and color"
        (keydown.escape)="close($event)"
      >
        <div class="search">
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <circle cx="9" cy="9" r="5.5" />
            <path d="m13 13 4 4" />
          </svg>
          <input
            #search
            type="search"
            placeholder="Search icons"
            aria-label="Search icons"
            autocomplete="off"
            [value]="query()"
            (input)="query.set(search.value)"
          />
        </div>

        <p class="group-label" id="project-icon-label">Icon</p>
        <div class="icon-grid" role="group" aria-labelledby="project-icon-label">
          @for (option of icons(); track option.id) {
            <button
              type="button"
              class="icon-option"
              [class.selected]="option.id === icon()"
              [attr.aria-pressed]="option.id === icon()"
              [attr.aria-label]="option.label"
              (click)="iconChange.emit(option.id)"
            >
              <app-project-icon [icon]="option.id" />
            </button>
          } @empty {
            <p class="empty">No icons match “{{ query() }}”.</p>
          }
        </div>

        <p class="group-label" id="project-color-label">Color</p>
        <div class="color-grid" role="group" aria-labelledby="project-color-label">
          @for (option of colorOptions(); track option.value) {
            <button
              type="button"
              class="color-option"
              [class.selected]="isColor(option.value)"
              [attr.aria-pressed]="isColor(option.value)"
              [attr.aria-label]="option.label"
              [attr.data-color]="option.value"
              (click)="colorChange.emit(option.value)"
            >
              <span class="swatch" [style.background]="option.value"></span>
            </button>
          }
        </div>
      </div>
    }
  `,
  host: {
    '(document:pointerdown)': 'closeIfOutside($event)',
    '(window:resize)': 'open.set(false)',
  },
  styles: `
    :host {
      position: relative;
      display: inline-block;
    }
    button {
      font: inherit;
      cursor: pointer;
      &:focus-visible {
        outline: 2px solid var(--theme-primary);
        outline-offset: 1px;
      }
    }
    .trigger {
      display: grid;
      place-items: center;
      width: 1.875rem;
      height: 1.875rem;
      padding: 0;
      border: 0;
      border-radius: 0.375rem;
      background: var(--hover-bg);
      app-project-icon {
        width: 1.125rem;
        height: 1.125rem;
      }
      &:hover,
      &[aria-expanded='true'] {
        background: var(--active-bg);
      }
    }
    /* While the intro hint is up, the icon pulses. */
    .trigger.pulse {
      app-project-icon {
        animation: icon-pulse 1.2s ease-in-out 3;
      }
    }
    @keyframes icon-pulse {
      50% {
        transform: scale(1.18);
      }
    }
    /* In the theme's primary color, like the primary button, so it stands out on the dialog. */
    .hint {
      position: absolute;
      top: calc(100% + 0.5rem);
      left: -0.375rem;
      z-index: 10;
      padding: 0.375rem 0.625rem;
      border-radius: 0.5rem;
      background: var(--theme-primary);
      color: var(--on-primary);
      font-weight: 500;
      font-size: var(--text-sm);
      line-height: 1.35;
      box-shadow: var(--elevation-2);
      white-space: nowrap;
      /* A small arrow pointing up at the icon. */
      &::before {
        content: '';
        position: absolute;
        top: -0.3125rem;
        left: 1.25rem;
        width: 0.5rem;
        height: 0.5rem;
        background: var(--theme-primary);
        transform: rotate(45deg);
      }
      pointer-events: none;
      opacity: 0;
      visibility: hidden;
      transform: translateY(-2px);
      transition:
        opacity var(--duration-fast) var(--ease-out),
        transform var(--duration-fast) var(--ease-out),
        visibility var(--duration-fast);
    }
    .hint.shown,
    .trigger:is(:hover, :focus-visible):not([aria-expanded='true']) + .hint {
      opacity: 1;
      visibility: visible;
      transform: none;
      transition-delay: 150ms;
    }
    @media (prefers-reduced-motion: reduce) {
      .trigger.pulse app-project-icon {
        animation: none;
      }
    }
    /* Fixed, so a dialog or card that clips its overflow can't cut the panel off. */
    .panel {
      position: fixed;
      z-index: 1000;
      width: min(20rem, calc(100vw - 2rem));
      overflow-y: auto;
      padding: 0.75rem;
      border: 1px solid var(--field-border);
      border-radius: 0.625rem;
      background: var(--theme-surface);
      box-shadow: 0 12px 32px rgb(0 0 0 / 18%);
      animation: menu-in var(--duration-fast) var(--ease-out);
    }
    .search {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0 0.625rem;
      border: 1px solid var(--field-border);
      border-radius: 0.5rem;
      svg {
        width: 1.125rem;
        height: 1.125rem;
        flex: 0 0 auto;
        fill: none;
        stroke: var(--ink-muted);
        stroke-linecap: round;
        stroke-width: 1.5;
      }
      input {
        width: 100%;
        min-width: 0;
        padding: 0.5rem 0;
        border: 0;
        background: transparent;
        color: var(--ink);
        font: inherit;
        outline: none;
      }
      &:focus-within {
        border-color: var(--theme-primary);
      }
    }
    .group-label {
      margin: 0.875rem 0 0.375rem;
      color: var(--ink-muted);
      font-size: var(--text-xs);
      font-weight: 600;
    }
    .icon-grid,
    .color-grid {
      display: grid;
      grid-template-columns: repeat(7, minmax(0, 1fr));
      gap: 0.25rem;
    }
    .icon-option,
    .color-option {
      display: grid;
      place-items: center;
      aspect-ratio: 1;
      padding: 0;
      border: 2px solid transparent;
      border-radius: 0.5rem;
      background: transparent;
      &:hover {
        background: var(--hover-bg);
      }
      &.selected {
        border-color: var(--ink-muted);
      }
    }
    .icon-option {
      color: var(--ink);
      app-project-icon {
        width: 1.25rem;
        height: 1.25rem;
        color: inherit;
      }
    }
    .swatch {
      width: 1.125rem;
      height: 1.125rem;
      border-radius: 50%;
    }
    .empty {
      grid-column: 1 / -1;
      margin: 0.25rem 0;
      color: var(--ink-muted);
      font-size: var(--text-sm);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectAppearancePicker implements OnInit {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      document.removeEventListener('scroll', this.onScroll, { capture: true });
      this.introTimers.forEach(clearTimeout);
    });
  }

  ngOnInit(): void {
    if (!this.introHint() || introHintSeen) return;
    introHintSeen = true;
    // Shown once the popup has settled, then gone on its own.
    this.introTimers.push(
      setTimeout(() => this.introShown.set(true), 300),
      setTimeout(() => this.introShown.set(false), 3800),
    );
  }

  private readonly introTimers: ReturnType<typeof setTimeout>[] = [];
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('search');

  /** The chosen icon id. */
  readonly icon = input<string | null>(null);
  /** The chosen hex color, or '' / null for none. */
  readonly color = input<string | null>(null);
  /** A color the project already has that isn't in the palette; shown last so it stays pickable. */
  readonly extraColor = input<ProjectColorOption | null>(null);
  /**
   * Show the "click to change" hint for a few seconds when the picker appears, the first time
   * only after each page load.
   */
  readonly introHint = input(false);

  readonly iconChange = output<string>();
  readonly colorChange = output<string>();
  /** Fires when the panel opens; focus has just moved from wherever it was to the picker. */
  readonly opened = output<void>();

  protected readonly open = signal(false);
  protected readonly introShown = signal(false);
  protected readonly query = signal('');
  protected readonly icons = computed(() => searchProjectIcons(this.query()));
  protected readonly colorOptions = computed(() => {
    const extra = this.extraColor();
    return extra ? [...PROJECT_COLORS, extra] : PROJECT_COLORS;
  });

  protected isColor(value: string): boolean {
    return value.toLowerCase() === (this.color() ?? '').toLowerCase();
  }

  /** Where the fixed panel sits: below the button, or above it when there's more room there. */
  protected readonly placement = signal<Placement>({ top: 0, left: 0, maxHeight: 448 });

  protected toggle(): void {
    if (this.open()) {
      this.open.set(false);
      return;
    }
    this.introShown.set(false);
    this.query.set('');
    this.placement.set(this.placeBelowOrAbove());
    this.open.set(true);
    this.opened.emit();
    // Scrolling anything but the panel itself would leave it floating in the wrong place.
    document.addEventListener('scroll', this.onScroll, { capture: true });
    queueMicrotask(() => this.searchInput()?.nativeElement.focus());
  }

  private readonly onScroll = (event: Event): void => {
    if (!this.open()) {
      document.removeEventListener('scroll', this.onScroll, { capture: true });
      return;
    }
    const panel = this.host.nativeElement.querySelector('.panel');
    if (panel?.contains(event.target as Node)) return;
    this.open.set(false);
    document.removeEventListener('scroll', this.onScroll, { capture: true });
  };

  private placeBelowOrAbove(): Placement {
    const gap = 8;
    const margin = 16;
    const preferred = 448;
    const panelWidth = Math.min(320, window.innerWidth - 2 * margin);
    const rect = this.trigger().nativeElement.getBoundingClientRect();
    const below = window.innerHeight - rect.bottom - gap - margin;
    const above = rect.top - gap - margin;
    const left = Math.max(margin, Math.min(rect.left, window.innerWidth - panelWidth - margin));
    if (below >= Math.min(preferred, 320) || below >= above) {
      return { top: rect.bottom + gap, left, maxHeight: Math.min(preferred, below) };
    }
    // Anchored by its bottom edge, so a short panel still sits right above the button.
    return {
      bottom: window.innerHeight - rect.top + gap,
      left,
      maxHeight: Math.min(preferred, above),
    };
  }

  /** Escape closes only the panel (not a dialog around the form) and returns focus to the button. */
  protected close(event: Event): void {
    event.stopPropagation();
    this.open.set(false);
    this.trigger().nativeElement.focus();
  }

  protected closeIfOutside(event: Event): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) {
      this.open.set(false);
    }
  }
}
