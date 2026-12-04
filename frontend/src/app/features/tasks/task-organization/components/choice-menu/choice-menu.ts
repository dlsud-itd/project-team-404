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

export interface ChoiceOption {
  value: string;
  label: string;
  group?: string;
  dotColor?: string;
}

/** The fixed panel's position in px from the viewport: a top or a bottom edge, plus left. */
interface Placement {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
}

interface ChoiceGroup {
  label: string | null;
  options: ChoiceOption[];
}

@Component({
  selector: 'app-choice-menu',
  templateUrl: './choice-menu.html',
  styleUrl: './choice-menu.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.compact]': 'compact()',
    '[class.inline]': 'inline()',
    '(document:click)': 'closeIfOutside($event)',
    '(window:resize)': 'open.set(false)',
  },
})
export class ChoiceMenu {
  readonly fieldId = input.required<string>();
  readonly label = input.required<string>();
  readonly options = input.required<readonly ChoiceOption[]>();
  readonly value = input('');
  readonly placeholder = input('Choose…');
  readonly error = input<string | null>(null);
  readonly hint = input<string | null>(null);
  readonly disabled = input(false);
  readonly compact = input(false);
  /** Keeps the full-size dropdown but leaves the label to screen readers, for a toolbar. */
  readonly hideLabel = input(false);
  readonly inline = input(false);
  readonly changed = output<string>();
  readonly opened = output<void>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly open = signal(false);
  protected readonly selectedLabel = computed(
    () =>
      this.options().find((option) => option.value === this.value())?.label ?? this.placeholder(),
  );
  protected readonly selectedDotColor = computed(
    () => this.options().find((option) => option.value === this.value())?.dotColor ?? null,
  );
  protected readonly groups = computed(() => {
    const groups = new Map<string | null, ChoiceOption[]>();
    for (const option of this.options()) {
      const label = option.group ?? null;
      const options = groups.get(label) ?? [];
      options.push(option);
      groups.set(label, options);
    }
    return [...groups].map(([label, options]) => ({ label, options }) satisfies ChoiceGroup);
  });

  /** Where the fixed panel sits, set each time it opens. */
  protected readonly placement = signal<Placement | null>(null);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stopWatchingScroll());
  }

  protected toggle(): void {
    if (this.disabled()) return;
    const opening = !this.open();
    if (opening) this.placement.set(this.place());
    this.open.set(opening);
    if (opening) {
      this.opened.emit();
      // A fixed panel would float off its button if anything behind it scrolled.
      document.addEventListener('scroll', this.onScroll, { capture: true });
    } else {
      this.stopWatchingScroll();
    }
  }

  /**
   * The panel is fixed, so it floats over a dialog instead of stretching it (which made the
   * dialog scroll). It opens below the button, or above when there's more room there, and is
   * as tall as its options up to the room it has.
   */
  private place(): Placement | null {
    const trigger = this.host.nativeElement.querySelector('.trigger');
    if (!trigger) return null;
    const rect = trigger.getBoundingClientRect();
    const gap = 6;
    const margin = 12;
    const below = window.innerHeight - rect.bottom - gap - margin;
    const above = rect.top - gap - margin;
    // A compact menu's small button lines up with the panel's right edge; a full one, its left.
    const width = this.compact() ? 192 : Math.max(rect.width, 208);
    const start = this.compact() ? rect.right - width : rect.left;
    const left = Math.max(margin, Math.min(start, window.innerWidth - width - margin));
    // Below unless it would be cramped there and there's more room above.
    if (below >= 240 || below >= above) {
      return { top: rect.bottom + gap, left, width, maxHeight: below };
    }
    return { bottom: window.innerHeight - rect.top + gap, left, width, maxHeight: above };
  }

  private readonly onScroll = (event: Event): void => {
    const panel = this.host.nativeElement.querySelector('.panel');
    if (panel?.contains(event.target as Node)) return;
    this.open.set(false);
    this.stopWatchingScroll();
  };

  private stopWatchingScroll(): void {
    document.removeEventListener('scroll', this.onScroll, { capture: true });
  }

  protected select(option: ChoiceOption): void {
    if (option.value === this.value()) return;
    this.changed.emit(option.value);
    this.open.set(false);
  }

  protected closeAndFocus(trigger: HTMLButtonElement, event: Event): void {
    if (!this.open()) return;
    event.stopPropagation();
    this.open.set(false);
    trigger.focus();
  }

  protected onFocusOut(event: FocusEvent, control: HTMLElement): void {
    const next = event.relatedTarget;
    if (next instanceof Node && control.contains(next)) return;
    if (next instanceof Node) this.open.set(false);
  }

  protected closeIfOutside(event: Event): void {
    if (!this.open()) return;
    const target = event.target;
    if (target instanceof Node && this.host.nativeElement.contains(target)) return;
    this.open.set(false);
  }
}
