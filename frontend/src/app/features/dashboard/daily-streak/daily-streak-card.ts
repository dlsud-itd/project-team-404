import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { DailyStreakStore } from '../shared/state/daily-streak.store';
import { DAILY_STREAK_MIN_DAYS, type DailyStreakDay } from '../shared/types/dashboard.types';

const DAY_LABEL = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

/**
 * The Streak page's daily streak: days in a row with at least one task ticked off. The count
 * shows from day three; before that the card says how to start one. Below it, the last four
 * weeks, a square a day.
 */
@Component({
  selector: 'app-daily-streak-card',
  templateUrl: './daily-streak-card.html',
  styleUrl: './daily-streak-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DailyStreakCard {
  protected readonly store = inject(DailyStreakStore);
  protected readonly minDays = DAILY_STREAK_MIN_DAYS;

  protected readonly streak = this.store.streak;
  protected readonly current = computed(() => this.streak()?.currentStreak ?? 0);
  protected readonly days = computed(() => this.streak()?.days ?? []);
  protected readonly today = computed(() => this.days().at(-1)?.date ?? null);

  constructor() {
    this.store.refresh();
  }

  protected dayLabel(day: DailyStreakDay): string {
    const date = DAY_LABEL.format(new Date(`${day.date}T00:00:00Z`));
    if (day.done) return `${date}: done`;
    return day.paused ? `${date}: day off` : `${date}: nothing done`;
  }

  protected plural(count: number): string {
    return `${count} ${count === 1 ? 'day' : 'days'}`;
  }
}
