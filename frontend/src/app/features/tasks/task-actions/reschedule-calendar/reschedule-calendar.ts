import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { addDays } from '../utils/reschedule-date.util';

interface CalendarDay {
  key: string;
  day: number;
  inMonth: boolean;
  label: string;
  past: boolean;
}

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

/** The YYYY-MM-DD of the first day of a date's month. */
function monthOf(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

/** Moves a YYYY-MM-01 date by whole months. */
function shiftMonth(month: string, by: number): string {
  const [year, value] = month.split('-').map(Number);
  const next = new Date(Date.UTC(year, value - 1 + by, 1));
  return next.toISOString().slice(0, 10);
}

function utc(date: string): Date {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

/**
 * A small month calendar for the Reschedule panel: picking a day reschedules the task to it.
 * Days before today can't be picked. Arrow keys move between days, Page Up/Down between months.
 */
@Component({
  selector: 'app-reschedule-calendar',
  template: `
    <div class="head">
      <button
        type="button"
        class="nav"
        aria-label="Previous month"
        [disabled]="atFirstMonth()"
        (click)="shift(-1)"
      >
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3.5 5.5 8 10 12.5" /></svg>
      </button>
      <p class="month" aria-live="polite">{{ monthLabel() }}</p>
      <button type="button" class="nav" aria-label="Next month" (click)="shift(1)">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5" /></svg>
      </button>
    </div>
    <div class="grid" role="grid" [attr.aria-label]="monthLabel()" (keydown)="onKeydown($event)">
      @for (weekday of weekdays; track weekday) {
        <span class="weekday" aria-hidden="true">{{ weekday }}</span>
      }
      @for (day of days(); track day.key) {
        <button
          type="button"
          class="day"
          role="gridcell"
          [class.outside]="!day.inMonth"
          [class.today]="day.key === today()"
          [class.selected]="day.key === selected()"
          [disabled]="day.past"
          [attr.data-date]="day.key"
          [attr.aria-label]="day.label"
          [attr.aria-selected]="day.key === selected()"
          [tabindex]="day.key === focusKey() ? 0 : -1"
          (click)="picked.emit(day.key)"
        >
          {{ day.day }}
        </button>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      padding: 0.25rem 0.375rem 0.375rem;
    }
    .head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 0.25rem;
    }
    .month {
      margin: 0;
      font-size: var(--text-sm);
      font-weight: 600;
    }
    .nav {
      display: inline-grid;
      place-items: center;
      width: 1.75rem;
      height: 1.75rem;
      padding: 0;
      border: 0;
      border-radius: 0.375rem;
      background: none;
      color: var(--ink-muted);
      cursor: pointer;
      &:hover:not(:disabled) {
        background: var(--hover-bg);
        color: var(--ink);
      }
      &:disabled {
        opacity: 0.35;
        cursor: default;
      }
      svg {
        width: 0.875rem;
        height: 0.875rem;
        fill: none;
        stroke: currentColor;
        stroke-width: 1.5;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(7, 1fr);
      gap: 0.125rem;
    }
    .weekday {
      padding: 0.25rem 0;
      color: var(--ink-muted);
      font-size: var(--text-xs);
      text-align: center;
    }
    .day {
      aspect-ratio: 1;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: none;
      color: var(--ink);
      font: inherit;
      font-size: var(--text-sm);
      cursor: pointer;
      &:hover:not(:disabled) {
        background: var(--hover-bg);
      }
      &.outside {
        color: var(--ink-muted);
      }
      &.today {
        color: var(--theme-primary);
        font-weight: 600;
      }
      &.selected {
        background: var(--theme-primary);
        color: var(--theme-on-primary, #fff);
      }
      &:disabled {
        opacity: 0.35;
        cursor: default;
      }
      &:focus-visible,
      .nav:focus-visible {
        outline: 2px solid var(--theme-primary);
        outline-offset: 1px;
      }
    }
    .nav:focus-visible {
      outline: 2px solid var(--theme-primary);
      outline-offset: 1px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RescheduleCalendar {
  /** Today in the user's timezone, YYYY-MM-DD. */
  readonly today = input.required<string>();
  /** The task's current day, marked in the calendar; empty for none. */
  readonly selected = input('');
  readonly picked = output<string>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  protected readonly weekdays = WEEKDAYS;
  /** The shown month's first day; starts on the task's month, or this month. */
  private readonly shownMonth = signal<string | null>(null);
  protected readonly month = computed(
    () =>
      this.shownMonth() ?? monthOf(this.selected() > this.today() ? this.selected() : this.today()),
  );
  private readonly focused = signal<string | null>(null);

  protected readonly monthLabel = computed(() =>
    new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
      utc(this.month()),
    ),
  );
  protected readonly atFirstMonth = computed(() => this.month() <= monthOf(this.today()));

  /** Six weeks from the Monday on or before the 1st, so the grid never changes height. */
  protected readonly days = computed<CalendarDay[]>(() => {
    const first = this.month();
    const offset = (utc(first).getUTCDay() + 6) % 7;
    const start = addDays(first, -offset);
    const format = new Intl.DateTimeFormat(undefined, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      timeZone: 'UTC',
    });
    return Array.from({ length: 42 }, (_, index) => {
      const key = addDays(start, index);
      return {
        key,
        day: Number(key.slice(8)),
        inMonth: key.slice(0, 7) === first.slice(0, 7),
        label: format.format(utc(key)),
        past: key < this.today(),
      };
    });
  });

  /** The one day reachable with Tab: the last one moved to, else the selected day or today. */
  protected readonly focusKey = computed(() => {
    const inView = (key: string | null) =>
      key && key >= this.today() && this.days().some((day) => day.key === key && day.inMonth);
    for (const key of [this.focused(), this.selected(), this.today()]) if (inView(key)) return key;
    return this.days().find((day) => day.inMonth && !day.past)?.key ?? null;
  });

  protected shift(by: number): void {
    this.shownMonth.set(shiftMonth(this.month(), by));
  }

  protected onKeydown(event: KeyboardEvent): void {
    const current = (event.target as HTMLElement).dataset['date'];
    if (!current) return;
    const step: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    let next: string;
    if (event.key in step) next = addDays(current, step[event.key]);
    else if (event.key === 'PageUp' || event.key === 'PageDown') {
      // The same day of the other month, or its last day when that month is shorter.
      const moved = shiftMonth(monthOf(current), event.key === 'PageUp' ? -1 : 1);
      const lastDay = Number(addDays(shiftMonth(moved, 1), -1).slice(8));
      const day = Math.min(Number(current.slice(8)), lastDay);
      next = `${moved.slice(0, 8)}${String(day).padStart(2, '0')}`;
    } else return;
    // The menu around the calendar uses the arrow keys too: keep them here.
    event.preventDefault();
    event.stopPropagation();
    if (next < this.today()) return;
    this.focused.set(next);
    this.shownMonth.set(monthOf(next));
    afterNextRender(() => this.host.querySelector<HTMLElement>(`[data-date="${next}"]`)?.focus(), {
      injector: this.injector,
    });
  }
}
