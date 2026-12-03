import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, of, switchMap } from 'rxjs';
import { SessionService } from '../../../auth/session/session.service';
import { TaskService } from '../../../tasks/task-crud/services/task.service';
import { DashboardService } from '../services/dashboard.service';
import { DAILY_STREAK_MIN_DAYS, type DailyStreak } from '../types/dashboard.types';

/**
 * The signed-in user's daily streak, shared by the top bar and the Streak page. It loads when
 * asked and again after every task ticked off or reopened, wherever that happened.
 */
@Injectable({ providedIn: 'root' })
export class DailyStreakStore {
  private readonly dashboard = inject(DashboardService);
  private readonly session = inject(SessionService);
  private readonly refreshes = new Subject<void>();

  private readonly value = signal<DailyStreak | null>(null);
  readonly streak = this.value.asReadonly();
  readonly loaded = signal(false);
  readonly error = signal(false);

  /** The streak in days, or 0 until it reaches the days it needs to show. */
  readonly shownDays = computed(() => {
    const days = this.value()?.currentStreak ?? 0;
    return days >= DAILY_STREAK_MIN_DAYS ? days : 0;
  });

  constructor() {
    this.refreshes
      .pipe(
        switchMap(() =>
          this.dashboard.dailyStreak().pipe(
            catchError(() => {
              this.error.set(true);
              return of(null);
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((streak) => {
        if (streak) {
          this.value.set(streak);
          this.error.set(false);
        }
        this.loaded.set(true);
      });

    inject(TaskService)
      .completions.pipe(takeUntilDestroyed())
      .subscribe(() => this.refresh());

    // Someone else signing in on this tab must not see the last user's streak.
    effect(() => {
      if (!this.session.currentUser()) {
        this.value.set(null);
        this.loaded.set(false);
      }
    });
  }

  refresh(): void {
    if (this.session.currentUser()) this.refreshes.next();
  }
}
