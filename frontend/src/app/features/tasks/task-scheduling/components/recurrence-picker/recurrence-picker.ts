import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  effect,
  inject,
  input,
  output,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { merge } from 'rxjs';
import {
  ChoiceMenu,
  type ChoiceOption,
} from '../../../task-organization/components/choice-menu/choice-menu';
import {
  RECURRENCE_ENDS_OPTIONS,
  RECURRENCE_OPTIONS,
  WEEKDAYS,
  type RecurrenceEnds,
  type TaskRecurrence,
  type Weekday,
} from '../../types/task-scheduling.types';
import { recurrenceSummary } from '../../utils/recurrence-label.util';
import { DatePicker } from '../date-picker/date-picker';

/**
 * The task form's Repeat choice, including weekly weekdays or monthly dates. The form owns the
 * controls and error messages.
 */
@Component({
  selector: 'app-recurrence-picker',
  imports: [ReactiveFormsModule, DatePicker, ChoiceMenu],
  templateUrl: './recurrence-picker.html',
  styleUrl: './recurrence-picker.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RecurrencePicker {
  readonly control = input.required<FormControl<TaskRecurrence>>();
  readonly days = input.required<FormControl<number[]>>();
  readonly interval = input.required<FormControl<number>>();
  readonly intervalCustom = input.required<FormControl<boolean>>();
  readonly ends = input.required<FormControl<RecurrenceEnds>>();
  readonly endDate = input.required<FormControl<string>>();
  /** YYYY-MM-DD; the first weekday to offer, and the earliest end date. */
  readonly startDate = input<string>('');
  readonly disabled = input(false);
  readonly error = input<string | null>(null);
  readonly daysError = input<string | null>(null);
  readonly intervalError = input<string | null>(null);
  readonly endDateError = input<string | null>(null);
  /** The user changed part of the rule. */
  readonly edited = output();

  protected readonly options = RECURRENCE_OPTIONS;
  protected readonly weekdays = WEEKDAYS;
  protected readonly endsOptions = RECURRENCE_ENDS_OPTIONS;
  protected readonly monthDays = Array.from({ length: 32 }, (_, index) => index + 1);
  protected readonly intervalOptions: readonly ChoiceOption[] = [
    { value: '1', label: 'Every month' },
    { value: '2', label: 'Every 2 months' },
    { value: 'custom', label: 'Custom interval…' },
  ];
  protected readonly monthDayOptions: readonly ChoiceOption[] = this.monthDays.map((day) => ({
    value: String(day),
    label: this.monthDayLabel(day),
  }));

  constructor() {
    // The form can change these controls too, e.g. when it loads a task; keep the view in step.
    const changes = inject(ChangeDetectorRef);
    effect((onCleanup) => {
      const subscription = merge(
        this.control().valueChanges,
        this.days().valueChanges,
        this.interval().valueChanges,
        this.intervalCustom().valueChanges,
        this.ends().valueChanges,
        this.endDate().valueChanges,
      ).subscribe(() => changes.markForCheck());
      onCleanup(() => subscription.unsubscribe());
    });
  }

  /** The selected repeat rule, to follow "Repeats"; null for a task that does not repeat. */
  protected label(): string | null {
    const ends = this.ends().value === 'date' ? this.endDate().value || null : null;
    const summary = recurrenceSummary(
      this.control().value,
      this.days().value,
      ends,
      undefined,
      this.interval().value,
    );
    return summary ? summary.charAt(0).toLowerCase() + summary.slice(1) : null;
  }

  protected hasDay(day: Weekday): boolean {
    return this.days().value.includes(day);
  }

  /** A new repeat is never left without an interval day. */
  protected chose(): void {
    const days = this.days();
    if (this.control().value === 'weekly' && !days.value.length) {
      days.setValue([this.startDay()]);
    } else if (this.control().value === 'monthly' && !days.value.length) {
      days.setValue([new Date().getDate()]);
    }
    if (this.control().value !== 'monthly') {
      this.interval().setValue(1);
      this.intervalCustom().setValue(false);
    }
    this.edited.emit();
  }

  protected chooseInterval(value: string): void {
    if (value === 'custom') {
      this.intervalCustom().setValue(true);
      const current = this.interval().value;
      if (!Number.isInteger(current) || current < 2 || current > 11) {
        this.interval().setValue(3);
      }
    } else {
      const selectedInterval = Number(value);
      if (selectedInterval !== 1 && selectedInterval !== 2) return;
      this.intervalCustom().setValue(false);
      this.interval().setValue(selectedInterval);
    }
    this.intervalCustom().markAsDirty();
    this.intervalCustom().markAsTouched();
    this.interval().markAsDirty();
    this.interval().markAsTouched();
    this.edited.emit();
  }

  protected toggleDay(day: Weekday, checked: boolean): void {
    const days = this.days();
    const others = days.value.filter((d) => d !== day);
    days.setValue(checked ? [...others, day].sort((a, b) => a - b) : others);
    days.markAsDirty();
    days.markAsTouched();
    this.edited.emit();
  }

  /** The start date's weekday, or today's when there is no start date yet. */
  private startDay(): Weekday {
    const start = this.startDate();
    if (start) {
      const [year, month, day] = start.split('-').map(Number);
      return new Date(year, month - 1, day).getDay() as Weekday;
    }
    return new Date().getDay() as Weekday;
  }

  protected monthDayLabel(day: number): string {
    if (day === 32) return 'Last day';
    const suffix =
      day % 100 >= 11 && day % 100 <= 13
        ? 'th'
        : (({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[day % 10] ?? 'th');
    return `${day}${suffix} day`;
  }

  protected addMonthDay(): void {
    const days = this.days();
    const next = this.monthDays.find((day) => !days.value.includes(day));
    if (next === undefined) return;
    days.setValue([...days.value, next].sort((a, b) => a - b));
    days.markAsDirty();
    days.markAsTouched();
    this.edited.emit();
  }

  protected removeMonthDay(day: number): void {
    const days = this.days();
    days.setValue(days.value.filter((value) => value !== day));
    days.markAsDirty();
    days.markAsTouched();
    this.edited.emit();
  }

  protected monthDayChanged(day: number, selection: string): void {
    const value = Number(selection);
    const days = this.days();
    if (
      !Number.isInteger(value) ||
      !this.monthDays.includes(value) ||
      days.value.some((selected) => selected === value && selected !== day)
    ) {
      return;
    }
    days.setValue(
      days.value.map((selected) => (selected === day ? value : selected)).sort((a, b) => a - b),
    );
    days.markAsDirty();
    days.markAsTouched();
    this.edited.emit();
  }
}
