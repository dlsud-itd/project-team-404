import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { SessionService } from '../../auth/session/session.service';
import type { DailyStreak } from '../shared/types/dashboard.types';
import { DailyStreakCard } from './daily-streak-card';

const URL = `${environment.apiBaseUrl}/api/dashboard/daily-streak`;

function days(done: string[], paused: string[] = []): DailyStreak['days'] {
  return ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'].map((date) => ({
    date,
    done: done.includes(date),
    paused: paused.includes(date),
  }));
}

describe('DailyStreakCard', () => {
  let http: HttpTestingController;

  function render(): HTMLElement {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: SessionService, useValue: { currentUser: () => ({ username: 'sam' }) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(DailyStreakCard);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function answer(_el: HTMLElement, streak: Partial<DailyStreak>): void {
    http.expectOne(URL).flush({
      currentStreak: 0,
      longestStreak: 0,
      doneToday: false,
      days: [],
      timezone: 'UTC',
      ...streak,
    });
    TestBed.tick();
  }

  afterEach(() => http.verify());

  it('shows the streak in days, the best run and the last days with today marked', () => {
    const el = render();
    answer(el, {
      currentStreak: 3,
      longestStreak: 8,
      doneToday: true,
      days: days(['2026-12-02', '2026-12-03', '2026-12-04'], ['2026-12-01']),
    });

    expect(el.querySelector('.count')?.textContent?.trim()).toBe('3 days');
    expect(el.querySelector('.best')?.textContent?.trim()).toBe('Best: 8 days');
    expect(el.querySelector('.note')?.textContent).toContain('Today is done');
    const squares = [...el.querySelectorAll('.days .day')];
    expect(squares.map((day) => day.classList.contains('done'))).toEqual([false, true, true, true]);
    expect(squares[0].classList).toContain('paused');
    expect(squares.at(-1)?.classList).toContain('today');
  });

  it('asks for a task today while the streak is still alive', () => {
    const el = render();
    answer(el, { currentStreak: 4, longestStreak: 4, doneToday: false });

    expect(el.querySelector('.note')?.textContent).toContain('Tick off a task today');
  });

  it('hides the count under three days and says how to start one', () => {
    const el = render();
    answer(el, { currentStreak: 2, longestStreak: 2 });

    expect(el.querySelector('.count')).toBeNull();
    expect(el.querySelector('.title')?.textContent).toContain('Tick off one task a day');
    expect(el.querySelector('.note')?.textContent).toContain("You're on 2 days so far.");
    expect(el.querySelector('.best')).toBeNull();
  });

  it('offers Try again when the streak cannot load', () => {
    const el = render();
    http.expectOne(URL).flush(null, { status: 500, statusText: 'Server Error' });
    TestBed.tick();

    expect(el.querySelector('[role="alert"]')?.textContent).toContain("couldn't load your streak");
    el.querySelector<HTMLButtonElement>('.retry')!.click();
    http.expectOne(URL).flush({
      currentStreak: 3,
      longestStreak: 3,
      doneToday: true,
      days: [],
      timezone: 'UTC',
    });
    TestBed.tick();
    expect(el.querySelector('.count')?.textContent?.trim()).toBe('3 days');
  });
});
