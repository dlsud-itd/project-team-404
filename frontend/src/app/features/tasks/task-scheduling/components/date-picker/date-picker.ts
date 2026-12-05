import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';

interface CalendarDay {
  key: string;
  day: number;
  inMonth: boolean;
  label: string;
  disabled: boolean;
}

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

function dateKey(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function fromKey(key: string): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function monthStart(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function addDays(key: string, days: number): string {
  const date = fromKey(key);
  return dateKey(new Date(date.getFullYear(), date.getMonth(), date.getDate() + days));
}

@Component({
  selector: 'app-date-picker',
  imports: [ReactiveFormsModule],
  templateUrl: './date-picker.html',
  styleUrl: './date-picker.scss',
  host: {
    '(document:click)': 'closeIfOutside($event)',
    '(keydown.escape)': 'closeCalendar($event)',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DatePicker {
  /** Holds a YYYY-MM-DD date, or an empty string. */
  readonly control = input<FormControl<string> | null>(null);
  /** The selected YYYY-MM-DD date when the picker is used outside a form control. */
  readonly value = input('');
  /** The input's id; its status message uses `<fieldId>-status`. */
  readonly fieldId = input.required<string>();
  readonly label = input.required<string>();
  readonly min = input<string | null>(null);
  readonly max = input<string | null>(null);
  readonly required = input(false);
  readonly showOptionalLabel = input(true);
  readonly disabled = input(false);
  readonly error = input<string | null>(null);
  /** The user changed the date. */
  readonly edited = output();
  readonly changed = output<string>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly dateField = viewChild<ElementRef<HTMLInputElement>>('dateField');
  private readonly calendarMonth = signal(monthStart(new Date()));
  private readonly focusKey = signal<string | null>(null);
  protected readonly open = signal(false);
  /** Where the open calendar sits on screen. It floats above any scrolling popup, so nothing clips it. */
  protected readonly place = signal<{ top: number; left: number } | null>(null);
  private readonly calendar = viewChild<ElementRef<HTMLElement>>('calendar');
  protected readonly weekdays = WEEKDAYS;
  protected readonly today = dateKey(new Date());
  private readonly selectedKey = signal('');

  protected readonly currentKey = computed(() => this.selectedKey());
  protected readonly formattedValue = computed(() => {
    const key = this.currentKey();
    return key
      ? fromKey(key).toLocaleDateString(undefined, {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        })
      : '';
  });
  protected readonly monthKey = computed(() => dateKey(this.calendarMonth()).slice(0, 7));
  protected readonly monthLabel = computed(() =>
    this.calendarMonth().toLocaleDateString(undefined, { month: 'long', year: 'numeric' }),
  );
  protected readonly isDisabled = computed(
    () => this.disabled() || this.control()?.disabled === true,
  );
  protected readonly weeks = computed(() => {
    const first = this.calendarMonth();
    const leading = (first.getDay() + 6) % 7;
    const days = Array.from({ length: 42 }, (_, index): CalendarDay => {
      const date = new Date(first.getFullYear(), first.getMonth(), 1 - leading + index);
      const key = dateKey(date);
      return {
        key,
        day: date.getDate(),
        inMonth: date.getMonth() === first.getMonth(),
        label: date.toLocaleDateString(undefined, {
          weekday: 'long',
          month: 'long',
          day: 'numeric',
          year: 'numeric',
        }),
        disabled:
          (this.min() !== null && key < this.min()!) || (this.max() !== null && key > this.max()!),
      };
    });
    return Array.from({ length: 6 }, (_, week) => days.slice(week * 7, week * 7 + 7));
  });
  protected readonly calendarTabKey = computed(() => {
    const month = this.monthKey();
    const inMonth = (key: string | null) => key?.startsWith(month) ?? false;
    return [this.focusKey(), this.currentKey(), this.today].find(inMonth) ?? `${month}-01`;
  });
  protected readonly canGoPrevious = computed(() => {
    if (!this.min()) return true;
    const month = this.calendarMonth();
    const previousMonthEnd = dateKey(new Date(month.getFullYear(), month.getMonth(), 0));
    return previousMonthEnd >= this.min()!;
  });
  protected readonly canGoNext = computed(() => {
    if (!this.max()) return true;
    const month = this.calendarMonth();
    const nextMonthStart = dateKey(new Date(month.getFullYear(), month.getMonth() + 1, 1));
    return nextMonthStart <= this.max()!;
  });

  constructor() {
    effect((onCleanup) => {
      const control = this.control();
      if (!control) {
        this.selectedKey.set(this.value());
        return;
      }
      this.selectedKey.set(control.value);
      const subscription = control.valueChanges.subscribe((value) => this.selectedKey.set(value));
      onCleanup(() => subscription.unsubscribe());
    });

    // Keep the open calendar beside its field while the page or popup scrolls or resizes.
    effect((onCleanup) => {
      if (!this.open()) return;
      const follow = () => this.position();
      afterNextRender(follow, { injector: this.injector });
      window.addEventListener('scroll', follow, true);
      window.addEventListener('resize', follow);
      onCleanup(() => {
        window.removeEventListener('scroll', follow, true);
        window.removeEventListener('resize', follow);
        this.place.set(null);
      });
    });
  }

  protected showCalendar(event?: Event): void {
    event?.preventDefault();
    if (this.isDisabled()) return;
    this.open.set(true);
    this.focusKey.set(null);
    const key = this.clampedKey(this.currentKey() || this.today);
    this.calendarMonth.set(monthStart(fromKey(key)));
  }

  protected toggleCalendar(): void {
    if (this.open()) {
      this.open.set(false);
      return;
    }
    this.showCalendar();
  }

  protected closeCalendar(event: Event): void {
    if (!this.open()) return;
    event.stopPropagation();
    this.open.set(false);
    this.dateField()?.nativeElement.focus();
  }

  protected closeIfOutside(event: Event): void {
    if (!this.open()) return;
    const target = event.target;
    if (target instanceof Node && this.host.nativeElement.contains(target)) return;
    this.open.set(false);
  }

  protected select(key: string): void {
    if (this.isDisabled() || this.isOutOfRange(key)) return;
    this.writeValue(key);
    this.open.set(false);
    this.dateField()?.nativeElement.focus();
  }

  protected clear(): void {
    if (this.isDisabled()) return;
    this.writeValue('');
  }

  focus(): void {
    this.dateField()?.nativeElement.focus();
  }

  protected shiftMonth(amount: number): void {
    const month = this.calendarMonth();
    this.calendarMonth.set(new Date(month.getFullYear(), month.getMonth() + amount, 1));
    this.focusKey.set(null);
  }

  protected todayDisabled(): boolean {
    return this.isOutOfRange(this.today);
  }

  protected onDayKey(event: KeyboardEvent, key: string): void {
    const weekday = (fromKey(key).getDay() + 6) % 7;
    const moves: Record<string, () => string> = {
      ArrowLeft: () => addDays(key, -1),
      ArrowRight: () => addDays(key, 1),
      ArrowUp: () => addDays(key, -7),
      ArrowDown: () => addDays(key, 7),
      Home: () => addDays(key, -weekday),
      End: () => addDays(key, 6 - weekday),
      PageUp: () => this.shiftedMonthKey(key, -1),
      PageDown: () => this.shiftedMonthKey(key, 1),
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    const next = move();
    if (this.isOutOfRange(next)) return;
    this.focusKey.set(next);
    this.calendarMonth.set(monthStart(fromKey(next)));
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLElement>(`[data-date="${next}"]`)?.focus(),
      { injector: this.injector },
    );
  }

  /**
   * Puts the calendar under its field, or above it when there is no room below, and keeps it
   * inside the window.
   */
  private position(): void {
    const field = this.dateField()?.nativeElement;
    const panel = this.calendar()?.nativeElement;
    if (!field || !panel) return;
    const margin = 8;
    const gap = 6;
    const anchor = field.getBoundingClientRect();
    const width = panel.offsetWidth;
    const height = panel.offsetHeight;
    const below = anchor.bottom + gap;
    const fitsBelow = below + height <= window.innerHeight - margin;
    const fitsAbove = anchor.top - gap - height >= margin;
    const top =
      fitsBelow || !fitsAbove
        ? Math.max(margin, Math.min(below, window.innerHeight - margin - height))
        : anchor.top - gap - height;
    const left = Math.max(margin, Math.min(anchor.left, window.innerWidth - margin - width));
    this.place.set({ top, left });
  }

  private shiftedMonthKey(key: string, amount: number): string {
    const date = fromKey(key);
    const length = new Date(date.getFullYear(), date.getMonth() + amount + 1, 0).getDate();
    return dateKey(
      new Date(date.getFullYear(), date.getMonth() + amount, Math.min(date.getDate(), length)),
    );
  }

  private clampedKey(key: string): string {
    if (this.min() && key < this.min()!) return this.min()!;
    if (this.max() && key > this.max()!) return this.max()!;
    return key;
  }

  private isOutOfRange(key: string): boolean {
    return (this.min() !== null && key < this.min()!) || (this.max() !== null && key > this.max()!);
  }

  private writeValue(key: string): void {
    const control = this.control();
    if (control) {
      control.setValue(key);
      control.markAsDirty();
    }
    this.selectedKey.set(key);
    this.changed.emit(key);
    this.edited.emit();
  }
}
