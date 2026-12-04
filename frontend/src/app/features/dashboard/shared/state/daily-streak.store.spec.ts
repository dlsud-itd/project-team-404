import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../../environments/environment';
import { SessionService } from '../../../auth/session/session.service';
import { TaskService } from '../../../tasks/task-crud/services/task.service';
import type { DailyStreak } from '../types/dashboard.types';
import { DailyStreakStore } from './daily-streak.store';

const URL = `${environment.apiBaseUrl}/api/dashboard/daily-streak`;

function streak(currentStreak: number): DailyStreak {
  return {
    currentStreak,
    longestStreak: 5,
    doneToday: false,
    pointsToday: 0,
    totalPoints: 0,
    dailyQuota: 5,
    days: [],
    timezone: 'UTC',
  };
}

describe('DailyStreakStore', () => {
  const user = signal<{ username: string } | null>({ username: 'sam' });
  let http: HttpTestingController;
  let store: DailyStreakStore;

  beforeEach(() => {
    user.set({ username: 'sam' });
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: SessionService, useValue: { currentUser: user } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    store = TestBed.inject(DailyStreakStore);
  });

  afterEach(() => http.verify());

  it('shows the streak only from three days on', () => {
    store.refresh();
    http.expectOne(URL).flush(streak(2));
    expect(store.streak()?.currentStreak).toBe(2);
    expect(store.shownDays()).toBe(0);

    store.refresh();
    http.expectOne(URL).flush(streak(3));
    expect(store.shownDays()).toBe(3);
  });

  it('loads again after a task is ticked off anywhere in the app', () => {
    store.refresh();
    http.expectOne(URL).flush(streak(3));

    TestBed.inject(TaskService).announceCompletion({
      taskId: 1,
      completedAt: '2026-12-04T01:00:00Z',
    });
    http.expectOne(URL).flush(streak(4));
    expect(store.shownDays()).toBe(4);
  });

  it('keeps the last streak when a refresh fails and says so', () => {
    store.refresh();
    http.expectOne(URL).flush(streak(5));

    store.refresh();
    http.expectOne(URL).flush(null, { status: 500, statusText: 'Server Error' });
    expect(store.error()).toBe(true);
    expect(store.shownDays()).toBe(5);
  });

  it('forgets the streak when the user signs out and asks for nothing while signed out', () => {
    store.refresh();
    http.expectOne(URL).flush(streak(5));

    user.set(null);
    TestBed.tick();
    expect(store.streak()).toBeNull();

    store.refresh();
    http.expectNone(URL);
  });
});
