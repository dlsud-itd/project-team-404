import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { DailyStreakStore } from '../shared/state/daily-streak.store';
import type { DailyStreakDay } from '../shared/types/dashboard.types';

const DAY_LABEL = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

const RANGE_LABEL = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

/**
 * The Habit points page's HP card. Each task ticked off earns 1 HP, up to the daily goal of 5:
 * today's HP out of the goal (the heart fills when it's reached), the HP earned in all, then the
 * last four weeks, a tile a day, fuller the more HP that day earned.
 */
@Component({
  selector: 'app-daily-streak-card',
  templateUrl: './daily-streak-card.html',
  styleUrl: './daily-streak-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DailyStreakCard {
  protected readonly store = inject(DailyStreakStore);

  protected readonly streak = this.store.streak;
  protected readonly days = computed(() => this.streak()?.days ?? []);
  protected readonly today = computed(() => this.days().at(-1)?.date ?? null);
  /** The dates the boxes cover, like "Nov 7 – Dec 4". */
  protected readonly range = computed(() => {
    const days = this.days();
    if (!days.length) return '';
    const format = (date: string) => RANGE_LABEL.format(new Date(`${date}T00:00:00Z`));
    return `${format(days[0].date)} – ${format(days.at(-1)!.date)}`;
  });

  protected readonly quota = computed(() => this.streak()?.dailyQuota ?? 5);
  protected readonly pointsToday = computed(() => this.streak()?.pointsToday ?? 0);
  protected readonly totalPoints = computed(() => this.streak()?.totalPoints ?? 0);
  /** The legend's shades, one per HP from 1 to the quota, as the fill each day box gets. */
  protected readonly scale = computed(() =>
    Array.from({ length: this.quota() }, (_, index) => (index + 1) / this.quota()),
  );
  /** Whether any day off falls in the four weeks: only then does the legend explain them. */
  protected readonly hasDaysOff = computed(() => this.days().some((day) => day.paused));
  /** All of today's HP earned: the pet is full for the day. */
  protected readonly goalReached = computed(() => this.pointsToday() >= this.quota());
  /** One entry per point of the quota, for the meter: true once that point is earned. */
  protected readonly meter = computed(() =>
    Array.from({ length: this.quota() }, (_, index) => index < this.pointsToday()),
  );

  constructor() {
    this.store.refresh();
  }

  /** How full a day's square is, 0 to 1, from its points out of the quota. */
  protected fill(day: DailyStreakDay): number {
    return Math.min(day.points / this.quota(), 1);
  }

  /** The day of the month, shown in its box. */
  protected dayOfMonth(day: DailyStreakDay): number {
    return Number(day.date.slice(8, 10));
  }

  protected dayLabel(day: DailyStreakDay): string {
    const date = DAY_LABEL.format(new Date(`${day.date}T00:00:00Z`));
    if (day.points > 0) return `${date}: ${day.points} HP`;
    return day.paused ? `${date}: day off` : `${date}: nothing done`;
  }
}
