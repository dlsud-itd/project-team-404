import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  type OnInit,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { mapTaskError } from '../../tasks/task-crud/mappers/task-error.mapper';
import { TaskService } from '../../tasks/task-crud/services/task.service';
import { DashboardStore, toDateKey } from '../dashboard.store';

const WEEKDAYS = [
  { short: 'Mo', long: 'Monday' },
  { short: 'Tu', long: 'Tuesday' },
  { short: 'We', long: 'Wednesday' },
  { short: 'Th', long: 'Thursday' },
  { short: 'Fr', long: 'Friday' },
  { short: 'Sa', long: 'Saturday' },
  { short: 'Su', long: 'Sunday' },
];

interface Cell {
  /** Local date, YYYY-MM-DD. */
  key: string;
  day: number;
  /** False for the faded days of the previous and next month. */
  inMonth: boolean;
  today: boolean;
  beforeToday: boolean;
  selected: boolean;
  /** Read out by screen readers, e.g. "Friday, October 30, 2 tasks". */
  label: string;
  /** Shown on hover, e.g. "2 tasks". */
  hint: string | null;
  hasTasks: boolean;
  allDone: boolean;
  overdue: boolean;
}

/** "2026-10-30" → a local Date (new Date('2026-10-30') would be read as UTC). */
function fromKey(key: string): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function addDays(key: string, days: number): string {
  const date = fromKey(key);
  return toDateKey(new Date(date.getFullYear(), date.getMonth(), date.getDate() + days));
}

/** Same day in another month, kept inside that month (Jan 31 + 1 month → Feb 28). */
function addMonths(key: string, months: number): string {
  const date = fromKey(key);
  const length = new Date(date.getFullYear(), date.getMonth() + months + 1, 0).getDate();
  return toDateKey(
    new Date(date.getFullYear(), date.getMonth() + months, Math.min(date.getDate(), length)),
  );
}

function monthStart(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

/** Remembers whether the calendar shows the whole month or just one week. */
export const MINI_CALENDAR_EXPANDED_KEY = 'mini-calendar-expanded';

function storedExpanded(): boolean {
  try {
    return localStorage.getItem(MINI_CALENDAR_EXPANDED_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function taskCount(count: number): string {
  return count === 1 ? '1 task' : `${count} tasks`;
}

@Component({
  selector: 'app-mini-calendar',
  template: `
    <section class="card" aria-labelledby="calendar-heading">
      <header class="head">
        <h2 id="calendar-heading" aria-live="polite">{{ monthLabel() }}</h2>
        <div class="nav">
          @if (!showingToday()) {
            <button type="button" class="today-button" (click)="goToday()">Today</button>
          }
          <button
            type="button"
            [attr.aria-label]="expanded() ? 'Previous month' : 'Previous week'"
            (click)="expanded() ? shift(-1) : shiftWeek(-1)"
          >
            ‹
          </button>
          <button
            type="button"
            [attr.aria-label]="expanded() ? 'Next month' : 'Next week'"
            (click)="expanded() ? shift(1) : shiftWeek(1)"
          >
            ›
          </button>
          <!-- Collapse to one week when the full month does not fit the sidebar. -->
          <button
            type="button"
            class="expand"
            [attr.aria-expanded]="expanded()"
            [attr.aria-label]="expanded() ? 'Show one week' : 'Show the whole month'"
            [title]="expanded() ? 'Show one week' : 'Show the whole month'"
            (click)="toggleExpanded()"
          >
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg>
          </button>
        </div>
      </header>

      <div class="viewport">
        <!-- Keyed on the month, so a new month is a new grid and its slide-in plays. -->
        @for (key of [monthKey()]; track key) {
          <div
            class="grid"
            role="grid"
            aria-labelledby="calendar-heading"
            [attr.data-slide]="slideFrom()"
          >
            <div class="row" role="row">
              @for (day of weekdays; track day.short) {
                <span class="weekday" role="columnheader" [attr.aria-label]="day.long">{{
                  day.short
                }}</span>
              }
            </div>
            @for (week of visibleWeeks(); track week[0].key) {
              <div class="row" role="row">
                @for (cell of week; track cell.key) {
                  <span class="cell" role="gridcell" [attr.aria-selected]="cell.selected">
                    <button
                      type="button"
                      class="day"
                      [class.outside]="!cell.inMonth && expanded()"
                      [class.today]="cell.today"
                      [class.selected]="cell.selected"
                      [attr.data-date]="cell.key"
                      [attr.aria-label]="cell.label"
                      [attr.aria-current]="cell.today ? 'date' : null"
                      [tabIndex]="cell.key === tabKey() ? 0 : -1"
                      (click)="select(cell.key)"
                      (keydown)="onKey($event, cell.key)"
                    >
                      {{ cell.day }}
                      @if (cell.hasTasks) {
                        <span
                          class="mark"
                          [class.mark--past]="cell.beforeToday"
                          [class.mark--pending]="!cell.allDone && !cell.overdue"
                          [class.mark--complete]="cell.allDone"
                          [class.mark--overdue]="cell.overdue"
                          aria-hidden="true"
                        ></span>
                      }
                    </button>
                  </span>
                }
              </div>
            }
          </div>
        }
      </div>

      @if (summary(); as summary) {
        <div class="summary">
          <p role="status">
            <strong>{{ summary.date }}</strong> · {{ summary.text }}
          </p>
          <div class="summary-actions">
            <button type="button" class="link add" (click)="addTask.emit(summary.key)">
              + Add task
            </button>
            <button type="button" class="link clear" (click)="clear()">Clear</button>
          </div>
        </div>
      }
      @if (store.error(); as error) {
        <p class="calendar-error" role="alert">{{ error }}</p>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    .head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.25rem;
      margin-bottom: 0.5rem;
    }
    h2 {
      margin: 0;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: var(--text-base);
      font-weight: 600;
    }
    .nav {
      display: flex;
      flex-shrink: 0;
      align-items: center;
    }
    button {
      font: inherit;
      cursor: pointer;
      &:focus-visible {
        outline: 2px solid var(--theme-primary);
        outline-offset: 1px;
      }
    }
    .nav button {
      min-width: 1.5rem;
      height: 1.5rem;
      border: 0;
      border-radius: 0.25rem;
      background: none;
      font-size: var(--text-md);
      &:hover {
        background: var(--hover-bg);
      }
    }
    .nav .expand {
      display: grid;
      place-items: center;
      margin-left: 0.125rem;
      svg {
        width: 0.875rem;
        height: 0.875rem;
        fill: none;
        stroke: currentColor;
        stroke-linecap: round;
        stroke-linejoin: round;
        stroke-width: 1.75;
        transition: transform var(--duration-fast) var(--ease-out);
      }
      &[aria-expanded='true'] svg {
        transform: rotate(180deg);
      }
    }
    .nav .today-button {
      margin-right: 0.25rem;
      padding: 0 0.5rem;
      border: 1px solid var(--divider);
      border-radius: 0.375rem;
      color: var(--ink);
      font-size: var(--text-xs);
      font-weight: 500;
    }
    .viewport {
      overflow: hidden;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(7, minmax(0, 1fr));
      row-gap: 0.125rem;
      text-align: center;
      &[data-slide='right'] {
        animation: slide-from-right var(--duration-slow) var(--ease-out);
      }
      &[data-slide='left'] {
        animation: slide-from-left var(--duration-slow) var(--ease-out);
      }
    }
    .row {
      display: contents;
    }
    .weekday {
      display: grid;
      place-items: center;
      height: 1.375rem;
      color: var(--ink);
      font-size: var(--text-xs);
      font-weight: 500;
    }
    .cell {
      display: grid;
      place-items: center;
    }
    .day {
      position: relative;
      display: grid;
      place-items: center;
      width: min(1.75rem, 100%);
      aspect-ratio: 1;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: none;
      color: var(--theme-text);
      font-size: var(--text-xs);
      transition: background-color var(--duration-fast) var(--ease-out);
      &:hover {
        background: var(--hover-bg);
      }
    }
    .mark {
      position: absolute;
      bottom: 0.125rem;
      left: 50%;
      width: 0.25rem;
      height: 0.25rem;
      transform: translateX(-50%);
      border-radius: 50%;
      background: var(--theme-muted);
      &.mark--past {
        opacity: 0.7;
      }
      &.mark--pending {
        background: var(--theme-muted);
      }
      &.mark--complete {
        background: color-mix(in srgb, var(--theme-success) 70%, #00c853);
      }
      &.mark--overdue {
        background: color-mix(in srgb, var(--theme-error) 70%, #ff1744);
      }
    }
    .outside {
      color: var(--theme-muted);
    }
    .today {
      background: var(--theme-primary);
      color: var(--on-primary);
      font-weight: 600;
      &:hover {
        background: color-mix(in srgb, var(--theme-primary) 88%, var(--theme-text));
      }
    }
    .selected {
      box-shadow: 0 0 0 2px var(--orange);
      font-weight: 600;
    }
    .selected:not(.today) {
      background: var(--active-bg);
    }
    .summary {
      margin-top: 0.625rem;
      padding-top: 0.5rem;
      border-top: 1px solid var(--theme-border);
      font-size: var(--text-xs);
      animation: fade-in 200ms ease;
      p {
        margin: 0 0 0.375rem;
      }
    }
    .summary-actions {
      display: flex;
      gap: 0.75rem;
    }
    .calendar-error {
      margin: 0.5rem 0 0;
      color: var(--error);
      font-size: var(--text-xs);
    }
    .link {
      padding: 0;
      border: 0;
      background: none;
      color: var(--theme-primary);
      font-size: var(--text-xs);
      font-weight: 600;
      &:hover {
        text-decoration: underline;
      }
    }
    .clear {
      color: var(--ink-muted);
    }
    @keyframes slide-from-right {
      from {
        opacity: 0;
        transform: translateX(1.5rem);
      }
    }
    @keyframes slide-from-left {
      from {
        opacity: 0;
        transform: translateX(-1.5rem);
      }
    }
    @keyframes fade-in {
      from {
        opacity: 0;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .grid[data-slide],
      .summary {
        animation: none;
      }
      .day {
        transition: none;
        &:hover {
          transform: none;
        }
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MiniCalendar implements OnInit {
  protected readonly store = inject(DashboardStore);
  private readonly tasks = inject(TaskService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  /** "+ Add task" for the selected day; emits its date, YYYY-MM-DD. */
  readonly addTask = output<string>();
  /** The selected date, YYYY-MM-DD. */
  readonly dateSelected = output<string>();

  protected readonly weekdays = WEEKDAYS;
  /** First day of the shown month. */
  private readonly month = signal(monthStart(new Date()));
  /** The day the keyboard was last on. */
  private readonly focusKey = signal<string | null>(null);
  /** Which side a new month slides in from; null until the month first changes. */
  protected readonly slideFrom = signal<'left' | 'right' | null>(null);
  /** The whole month, or just the week containing the keyboard, selection or today. */
  protected readonly expanded = signal(storedExpanded());

  ngOnInit(): void {
    this.store.startLoading();
    this.tasks
      .listAll({ status: 'all' })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (tasks) => this.store.setAppTasks(tasks),
        error: (error: unknown) => this.store.fail(mapTaskError(error).message),
      });
    this.tasks.completions
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ taskId, completedAt }) => this.store.setTaskCompletion(taskId, completedAt));
  }

  private readonly selectedKey = computed(() => this.store.filter().due ?? null);
  protected readonly monthKey = computed(() => toDateKey(this.month()).slice(0, 7));
  protected readonly showingToday = computed(
    () => this.monthKey() === this.store.today().slice(0, 7),
  );

  protected readonly monthLabel = computed(() =>
    this.month().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
  );

  /** Enough full weeks for the month, Monday first, padded with adjacent-month days. */
  protected readonly weeks = computed(() => {
    const first = this.month();
    const leading = (first.getDay() + 6) % 7;
    const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const weekCount = Math.ceil((leading + daysInMonth) / 7);
    const today = this.store.today();
    const selected = this.selectedKey();
    const byDay = this.store.tasksByDay();

    const cells = Array.from({ length: weekCount * 7 }, (_, i): Cell => {
      const date = new Date(first.getFullYear(), first.getMonth(), 1 - leading + i);
      const key = toDateKey(date);
      const tasks = byDay.get(key) ?? [];
      const longDate = date.toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
      });
      return {
        key,
        day: date.getDate(),
        inMonth: date.getMonth() === first.getMonth(),
        today: key === today,
        beforeToday: key < today,
        selected: key === selected,
        label: tasks.length ? `${longDate}, ${taskCount(tasks.length)}` : longDate,
        hint: tasks.length ? taskCount(tasks.length) : null,
        hasTasks: tasks.length > 0,
        allDone: tasks.length > 0 && tasks.every((task) => task.done),
        overdue: tasks.some((task) => !task.done && this.store.statusOf(task) === 'overdue'),
      };
    });
    return Array.from({ length: weekCount }, (_, week) => cells.slice(week * 7, week * 7 + 7));
  });

  /** The rows shown: the whole month, or the one holding the Tab day. */
  protected readonly visibleWeeks = computed(() => {
    const weeks = this.weeks();
    if (this.expanded()) return weeks;
    const key = this.tabKey();
    return weeks.filter((week) => week.some((cell) => cell.key === key)).slice(0, 1);
  });

  /** The one day reachable with Tab: where the keyboard was, else the selected day, today or the 1st. */
  protected readonly tabKey = computed(() => {
    const month = this.monthKey();
    const inMonth = (key: string | null) => key?.startsWith(month) ?? false;
    return [this.focusKey(), this.selectedKey(), this.store.today()].find(inMonth) ?? `${month}-01`;
  });

  protected readonly summary = computed(() => {
    const key = this.selectedKey();
    if (!key) return null;
    const tasks = this.store.tasksByDay().get(key) ?? [];
    const open = tasks.filter((t) => !t.done).length;
    let text = 'Nothing due';
    if (tasks.length) text = open ? `${taskCount(open)} to do` : 'All done';
    if (tasks.length && open && open < tasks.length) text += `, ${tasks.length - open} done`;
    return {
      key,
      date: fromKey(key).toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      }),
      text,
    };
  });

  /** Shows the selected day and opens it in the Tasks page. */
  protected select(key: string): void {
    this.focusKey.set(key);
    this.store.filter.set({ due: key });
    this.showMonthOf(key);
    this.dateSelected.emit(key);
  }

  protected clear(): void {
    this.store.filter.set({});
  }

  protected shift(months: number): void {
    const m = this.month();
    this.setMonth(new Date(m.getFullYear(), m.getMonth() + months, 1));
  }

  /** A week back or forward, in the one-week view; it crosses into the next month as needed. */
  protected shiftWeek(weeks: number): void {
    const next = addDays(this.tabKey(), weeks * 7);
    this.showMonthOf(next);
    this.focusKey.set(next);
  }

  protected toggleExpanded(): void {
    const next = !this.expanded();
    this.expanded.set(next);
    try {
      localStorage.setItem(MINI_CALENDAR_EXPANDED_KEY, String(next));
    } catch {
      // Not remembered when storage is blocked.
    }
  }

  protected goToday(): void {
    const today = this.store.today();
    this.showMonthOf(today);
    this.focusKey.set(today);
  }

  /** Grid keys: arrows by day and week, Home/End for the week, Page Up/Down for the month. */
  protected onKey(event: KeyboardEvent, key: string): void {
    const weekday = (fromKey(key).getDay() + 6) % 7;
    const moves: Record<string, () => string> = {
      ArrowLeft: () => addDays(key, -1),
      ArrowRight: () => addDays(key, 1),
      ArrowUp: () => addDays(key, -7),
      ArrowDown: () => addDays(key, 7),
      Home: () => addDays(key, -weekday),
      End: () => addDays(key, 6 - weekday),
      PageUp: () => addMonths(key, -1),
      PageDown: () => addMonths(key, 1),
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();

    const next = move();
    this.showMonthOf(next);
    this.focusKey.set(next);
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLElement>(`[data-date="${next}"]`)?.focus(),
      { injector: this.injector },
    );
  }

  private showMonthOf(key: string): void {
    this.setMonth(monthStart(fromKey(key)));
  }

  private setMonth(month: Date): void {
    const step = month.getTime() - this.month().getTime();
    if (step === 0) return;
    this.slideFrom.set(step > 0 ? 'right' : 'left');
    this.month.set(month);
  }
}
