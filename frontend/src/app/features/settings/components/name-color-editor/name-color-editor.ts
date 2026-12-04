import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
  type OnInit,
} from '@angular/core';
import { PROJECT_COLORS } from '../../../projects/shared/project-appearance';
import { SETTING_NAME_MAX_LENGTH, type NameAndColor } from '../../types/settings.types';

/**
 * The inline form that creates or edits a label or priority level: a name, checked live against
 * the names already taken, and a color picked from a fixed palette (the project colors).
 */
@Component({
  selector: 'app-name-color-editor',
  host: { '(document:click)': 'closeOnOutsideClick($event)' },
  template: `
    <form class="editor" (submit)="submit($event)" novalidate>
      <label class="visually-hidden" [for]="idPrefix() + '-name'">{{ kind() }} name</label>
      <input
        #nameInput
        class="name"
        [id]="idPrefix() + '-name'"
        [value]="name()"
        [maxLength]="maxLength"
        [placeholder]="placeholder()"
        autocomplete="off"
        [attr.aria-invalid]="!!problem()"
        [attr.aria-describedby]="idPrefix() + '-status'"
        (input)="name.set(nameInput.value)"
        (keydown.escape)="cancelled.emit()"
      />
      @if (showColor()) {
        <div class="color-field" (keydown.escape)="closePalette($event)">
          <button
            type="button"
            class="color"
            aria-haspopup="true"
            [id]="idPrefix() + '-color'"
            [attr.aria-expanded]="paletteOpen()"
            [attr.aria-label]="kind() + ' color: ' + colorName()"
            (click)="paletteOpen.set(!paletteOpen())"
          >
            <span class="current" [style.background]="color()"></span>
            <svg class="chevron" viewBox="0 0 12 12" aria-hidden="true">
              <path d="M3 4.5 6 7.5 9 4.5" />
            </svg>
          </button>
          @if (paletteOpen()) {
            <div class="palette" role="group" [attr.aria-label]="kind() + ' colors'">
              @for (option of colors(); track option.value) {
                <button
                  type="button"
                  class="option"
                  [attr.data-color]="option.value"
                  [attr.aria-label]="option.label"
                  [attr.aria-pressed]="isColor(option.value)"
                  [title]="option.label"
                  [style.background]="option.value"
                  (click)="pick(option.value)"
                ></button>
              }
            </div>
          }
        </div>
      }
      <button type="submit" class="save" [disabled]="busy() || !canSave()">
        {{ busy() ? 'Saving…' : submitLabel() }}
      </button>
      @if (showCancel()) {
        <button type="button" class="cancel" [disabled]="busy()" (click)="cancelled.emit()">
          Cancel
        </button>
      }
      <p class="status" [id]="idPrefix() + '-status'" aria-live="polite">
        {{ problem() ?? serverError() ?? '' }}
      </p>
    </form>
  `,
  styles: `
    .editor {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
      width: 100%;
    }
    .name {
      flex: 1 1 10rem;
      min-width: 0;
      padding: 0.5rem 0.625rem;
      border: 1px solid var(--field-border);
      border-radius: 0.375rem;
      background: var(--theme-surface);
      color: var(--ink);
      font: inherit;
      &[aria-invalid='true'] {
        border-color: var(--error);
      }
    }
    .color-field {
      position: relative;
    }
    /* The trigger: the chosen color as a dot, and a chevron. */
    button.color {
      gap: 0.375rem;
      padding: 0 0.5rem 0 0.625rem;
      background: var(--theme-surface);
      &:hover:not(:disabled),
      &[aria-expanded='true'] {
        background: var(--hover-bg);
      }
    }
    .current {
      width: 1.125rem;
      height: 1.125rem;
      border: 1px solid rgb(0 0 0 / 0.12);
      border-radius: 50%;
    }
    .chevron {
      width: 0.75rem;
      height: 0.75rem;
      fill: none;
      stroke: var(--ink-muted);
      stroke-width: 1.5;
    }
    /* The fixed palette, in rows of seven, floating under the trigger. */
    .palette {
      position: absolute;
      top: calc(100% + 0.375rem);
      left: 0;
      z-index: 20;
      display: grid;
      grid-template-columns: repeat(7, 1.75rem);
      gap: 0.5rem;
      padding: 0.75rem;
      border: 1px solid var(--divider);
      border-radius: 0.75rem;
      background: var(--theme-surface);
      box-shadow: var(--elevation-2);
    }
    @media (max-width: 30rem) {
      .palette {
        right: 0;
        left: auto;
        grid-template-columns: repeat(5, 1.75rem);
        max-width: calc(100vw - 2rem);
      }
    }
    button.option {
      width: 1.75rem;
      height: 1.75rem;
      min-height: 0;
      padding: 0;
      border: 1px solid rgb(0 0 0 / 0.12);
      border-radius: 50%;
      transition: transform var(--duration-fast) var(--ease-out);
      &:hover {
        transform: scale(1.12);
      }
      /* The chosen one: a ring in the text color, set off by a gap in the surface color. */
      &[aria-pressed='true'] {
        box-shadow:
          0 0 0 2px var(--theme-surface),
          0 0 0 4px var(--ink);
      }
    }
    button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-height: var(--btn-height);
      padding: 0 var(--btn-padding-x);
      border: 1px solid var(--field-border);
      border-radius: var(--btn-radius);
      font: inherit;
      font-size: var(--btn-font-size);
      font-weight: var(--btn-weight);
      cursor: pointer;
      transition:
        background-color var(--duration-fast) var(--ease-out),
        filter var(--duration-fast) var(--ease-out);
      &:disabled {
        opacity: 0.55;
        cursor: not-allowed;
      }
    }
    .save {
      border-color: var(--theme-primary);
      background: var(--theme-primary);
      color: var(--on-primary);
      &:hover:not(:disabled) {
        filter: brightness(1.08);
      }
    }
    .cancel {
      background: var(--theme-surface);
      color: var(--ink);
      &:hover:not(:disabled) {
        background: var(--hover-bg);
      }
    }
    input:focus-visible,
    button:focus-visible {
      outline: 2px solid var(--theme-primary);
      outline-offset: 2px;
    }
    .status {
      flex-basis: 100%;
      min-height: 1.125rem;
      margin: 0;
      color: var(--error);
      font-size: var(--text-sm);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NameColorEditor implements OnInit {
  /** Makes the input ids unique on the page. */
  readonly idPrefix = input.required<string>();
  /** "Label" or "Priority", for the hidden field labels and messages. */
  readonly kind = input('Label');
  readonly initialName = input('');
  readonly initialColor = input<string | null>(null);
  // Teal, from the palette.
  readonly defaultColor = input('#158FAD');
  /** False hides the color picker; the editor then saves `color: null`. */
  readonly showColor = input(true);
  /** Names already in use, compared without case or surrounding spaces. */
  readonly takenNames = input<readonly string[]>([]);
  readonly submitLabel = input('Save');
  readonly placeholder = input('');
  readonly showCancel = input(true);
  readonly autofocus = input(false);
  readonly busy = input(false);
  readonly serverError = input<string | null>(null);

  readonly saved = output<NameAndColor>();
  readonly cancelled = output<void>();

  protected readonly maxLength = SETTING_NAME_MAX_LENGTH;
  protected readonly name = signal('');
  protected readonly color = signal('');
  protected readonly paletteOpen = signal(false);
  /** The palette, plus the current color when it isn't one of them (an older custom color). */
  protected readonly colors = computed(() => {
    const current = this.color();
    return PROJECT_COLORS.some((option) => this.same(option.value, current)) || !current
      ? PROJECT_COLORS
      : [...PROJECT_COLORS, { value: current, label: 'Current color' }];
  });
  protected readonly colorName = computed(
    () => this.colors().find((option) => this.same(option.value, this.color()))?.label ?? 'Custom',
  );
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly nameInput = viewChild.required<ElementRef<HTMLInputElement>>('nameInput');

  private readonly taken = computed(
    () => new Set(this.takenNames().map((name) => name.trim().toLocaleLowerCase())),
  );
  /** Why the name can't be saved, shown as the user types. Blank names just disable saving. */
  protected readonly problem = computed(() => {
    const name = this.name().trim();
    if (name && this.taken().has(name.toLocaleLowerCase())) {
      return `${this.kind()} “${name}” already exists.`;
    }
    return null;
  });
  protected readonly canSave = computed(() => !!this.name().trim() && !this.problem());

  ngOnInit(): void {
    this.reset();
    if (this.autofocus()) queueMicrotask(() => this.nameInput().nativeElement.focus());
  }

  /** Back to the starting name and color, e.g. after a create succeeds. */
  reset(): void {
    this.name.set(this.initialName());
    this.color.set(this.initialColor() ?? this.defaultColor());
  }

  protected isColor(value: string): boolean {
    return this.same(value, this.color());
  }

  protected pick(value: string): void {
    this.color.set(value);
    this.paletteOpen.set(false);
    this.host.querySelector<HTMLButtonElement>('button.color')?.focus();
  }

  /** Escape closes the palette, not the whole editor. */
  protected closePalette(event: Event): void {
    if (!this.paletteOpen()) return;
    event.stopPropagation();
    this.paletteOpen.set(false);
    this.host.querySelector<HTMLButtonElement>('button.color')?.focus();
  }

  protected closeOnOutsideClick(event: MouseEvent): void {
    if (!this.paletteOpen()) return;
    const field = this.host.querySelector('.color-field');
    if (field && !field.contains(event.target as Node)) this.paletteOpen.set(false);
  }

  private same(left: string, right: string): boolean {
    return left.toUpperCase() === right.toUpperCase();
  }

  protected submit(event: Event): void {
    event.preventDefault();
    if (this.busy() || !this.canSave()) return;
    this.saved.emit({
      name: this.name().trim(),
      color: this.showColor() ? this.color().toUpperCase() : null,
    });
  }
}
