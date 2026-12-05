import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { StatusesStore } from '../../../../settings/state/statuses.store';
import {
  STATUS_CATEGORIES,
  statusCategoryColor,
  statusColor,
  type StatusCategory,
  type StatusSetting,
} from '../../../../settings/types/settings.types';

/** The fixed menu's position in px from the viewport: a top or a bottom edge, plus left. */
interface Placement {
  top?: number;
  bottom?: number;
  left: number;
  maxHeight: number;
}

/**
 * A task's status as a colored pill, like a Notion select: clicking it opens a menu of the
 * user's statuses, grouped Todo / In progress / Complete, and picking one emits it. The menu is
 * fixed to the viewport, so a list or dialog that clips its overflow can't cut it off.
 */
@Component({
  selector: 'app-status-select',
  template: `
    <button
      #trigger
      type="button"
      class="pill"
      [style.--status-color]="color()"
      [disabled]="disabled()"
      aria-haspopup="menu"
      [attr.aria-expanded]="open()"
      [attr.aria-label]="'Status of ' + taskTitle() + ': ' + (name() ?? 'none') + '. Change status'"
      (click)="toggle()"
      (keydown.escape)="close($event)"
    >
      <span class="dot" aria-hidden="true"></span>
      <span class="name">{{ name() ?? 'No status' }}</span>
    </button>

    @if (open()) {
      <div
        class="menu"
        role="menu"
        [attr.aria-label]="'Status of ' + taskTitle()"
        [style.top.px]="placement().top ?? null"
        [style.bottom.px]="placement().bottom ?? null"
        [style.left.px]="placement().left"
        [style.max-height.px]="placement().maxHeight"
        (keydown)="onMenuKeydown($event)"
      >
        @if (!store.loaded()) {
          <p class="note" role="status">Loading statuses…</p>
        }
        @for (group of groups(); track group.value) {
          <p class="group" role="presentation">{{ group.label }}</p>
          @for (status of group.statuses; track status.id) {
            <button
              type="button"
              class="option"
              role="menuitemradio"
              [attr.aria-checked]="status.id === statusId()"
              [style.--status-color]="statusColorOf(status)"
              (click)="pick(status)"
            >
              <span class="chip"
                ><span class="dot" aria-hidden="true"></span>{{ status.name }}</span
              >
              @if (status.id === statusId()) {
                <svg class="check" viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
                </svg>
              }
            </button>
          }
        }
      </div>
    }
  `,
  host: {
    '(document:pointerdown)': 'closeIfOutside($event)',
    '(window:resize)': 'open.set(false)',
  },
  styles: `
    :host {
      display: inline-flex;
      min-width: 0;
      max-width: 100%;
    }
    button {
      font: inherit;
      cursor: pointer;
      &:focus-visible {
        outline: 2px solid var(--theme-primary);
        outline-offset: 1px;
      }
    }
    .dot {
      flex: none;
      width: 0.5rem;
      height: 0.5rem;
      border-radius: 50%;
      background: var(--status-color);
    }
    /* A soft tint of the status color, like a Notion select tag. */
    .pill,
    .chip {
      display: inline-flex;
      align-items: center;
      gap: 0.375rem;
      min-width: 0;
      max-width: 100%;
      padding: 0.1875rem 0.5rem;
      border: 0;
      border-radius: 999px;
      background: color-mix(in srgb, var(--status-color) 16%, transparent);
      color: var(--ink);
      font-size: var(--text-xs);
      font-weight: 500;
      line-height: 1.3;
      white-space: nowrap;
    }
    .pill {
      transition: background-color var(--duration-fast) var(--ease-out);
      &:hover:not(:disabled),
      &[aria-expanded='true'] {
        background: color-mix(in srgb, var(--status-color) 28%, transparent);
      }
      &:disabled {
        cursor: progress;
        opacity: 0.6;
      }
    }
    .name {
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .menu {
      position: fixed;
      z-index: 1000;
      width: 13.5rem;
      overflow-y: auto;
      padding: 0.375rem;
      border-radius: 0.5rem;
      background: var(--theme-surface);
      box-shadow: var(--elevation-2);
      scrollbar-width: thin;
      animation: menu-in var(--duration-fast) var(--ease-out);
    }
    .group {
      margin: 0.375rem 0.5rem 0.25rem;
      color: var(--ink-muted);
      font-size: var(--text-xs);
      font-weight: 600;
      &:first-child {
        margin-top: 0.125rem;
      }
    }
    .option {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      width: 100%;
      padding: 0.3125rem 0.5rem;
      border: 0;
      border-radius: 0.375rem;
      background: none;
      color: var(--ink);
      text-align: left;
      &:hover,
      &:focus-visible {
        background: var(--hover-bg);
        outline: none;
      }
    }
    .check {
      flex: none;
      width: 1rem;
      height: 1rem;
      fill: none;
      stroke: var(--theme-primary);
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .note {
      margin: 0.25rem 0.5rem;
      color: var(--ink-muted);
      font-size: var(--text-sm);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatusSelect {
  protected readonly store = inject(StatusesStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly statusColorOf = statusColor;

  /** The task's status id, or null when it has none. */
  readonly statusId = input<number | null>(null);
  /** The status's name, color and category as the task carries them, shown before the list loads. */
  readonly statusName = input<string | null>(null);
  readonly statusColor = input<string | null>(null);
  readonly statusCategory = input<StatusCategory | null>(null);
  /** For the button's accessible name. */
  readonly taskTitle = input.required<string>();
  readonly disabled = input(false);

  readonly changed = output<number>();

  protected readonly open = signal(false);
  protected readonly placement = signal<Placement>({ top: 0, left: 0, maxHeight: 320 });

  private readonly current = computed(() => this.store.byId(this.statusId()));
  protected readonly name = computed(() => this.current()?.name ?? this.statusName());
  protected readonly color = computed(
    () =>
      this.current()?.color ??
      this.statusColor() ??
      statusCategoryColor(this.current()?.category ?? this.statusCategory()),
  );

  /** The statuses by category, in the user's order; empty categories are left out. */
  protected readonly groups = computed(() =>
    STATUS_CATEGORIES.map((category) => ({
      ...category,
      statuses: this.store.byCategory(category.value),
    })).filter((group) => group.statuses.length > 0),
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stopWatchingScroll());
  }

  protected toggle(): void {
    if (this.open()) {
      this.open.set(false);
      this.stopWatchingScroll();
      return;
    }
    this.placement.set(this.place());
    this.open.set(true);
    // Scrolling the page would leave the fixed menu floating away from its pill.
    document.addEventListener('scroll', this.onScroll, { capture: true });
    this.store.ensureLoaded().subscribe({ complete: () => this.focusChecked(), error: () => {} });
  }

  protected pick(status: StatusSetting): void {
    this.open.set(false);
    this.stopWatchingScroll();
    this.trigger()?.focus();
    if (status.id !== this.statusId()) this.changed.emit(status.id);
  }

  protected close(event: Event): void {
    if (!this.open()) return;
    event.stopPropagation();
    this.open.set(false);
    this.stopWatchingScroll();
    this.trigger()?.focus();
  }

  /** Up and Down move between the options; Escape closes and returns to the pill. */
  protected onMenuKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      this.close(event);
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const options = this.options();
    const index = options.indexOf(document.activeElement as HTMLButtonElement);
    const step = event.key === 'ArrowDown' ? 1 : -1;
    options[(index + step + options.length) % options.length]?.focus();
  }

  protected closeIfOutside(event: Event): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) {
      this.open.set(false);
      this.stopWatchingScroll();
    }
  }

  /** Below the pill, or above it when there's more room there. */
  private place(): Placement {
    const gap = 4;
    const margin = 12;
    const width = 216;
    const rect = this.trigger()!.getBoundingClientRect();
    const below = window.innerHeight - rect.bottom - gap - margin;
    const above = rect.top - gap - margin;
    const left = Math.max(margin, Math.min(rect.left, window.innerWidth - width - margin));
    if (below >= 240 || below >= above) {
      return { top: rect.bottom + gap, left, maxHeight: below };
    }
    return { bottom: window.innerHeight - rect.top + gap, left, maxHeight: above };
  }

  private readonly onScroll = (event: Event): void => {
    const menu = this.host.nativeElement.querySelector('.menu');
    if (menu?.contains(event.target as Node)) return;
    this.open.set(false);
    this.stopWatchingScroll();
  };

  private stopWatchingScroll(): void {
    document.removeEventListener('scroll', this.onScroll, { capture: true });
  }

  private trigger(): HTMLButtonElement | null {
    return this.host.nativeElement.querySelector('.pill');
  }

  private options(): HTMLButtonElement[] {
    return [...this.host.nativeElement.querySelectorAll<HTMLButtonElement>('.option')];
  }

  /** Focus starts on the current status, or the first one, once the menu has rendered. */
  private focusChecked(): void {
    setTimeout(() => {
      const options = this.options();
      (
        options.find((option) => option.getAttribute('aria-checked') === 'true') ?? options[0]
      )?.focus();
    });
  }
}
