import {
  ChangeDetectionStrategy,
  Component,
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
  readonly inline = input(false);
  readonly changed = output<string>();
  readonly opened = output<void>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly open = signal(false);
  protected readonly selectedLabel = computed(
    () =>
      this.options().find((option) => option.value === this.value())?.label ?? this.placeholder(),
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

  protected toggle(): void {
    if (this.disabled()) return;
    const opening = !this.open();
    this.open.set(opening);
    if (opening) this.opened.emit();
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
