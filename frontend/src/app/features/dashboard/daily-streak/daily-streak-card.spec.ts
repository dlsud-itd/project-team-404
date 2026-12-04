import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { SessionService } from '../../auth/session/session.service';
import type { DailyStreak } from '../shared/types/dashboard.types';
import { DailyStreakCard } from './daily-streak-card';

const URL = `${environment.apiBaseUrl}/api/dashboard/daily-streak`;

/** Four days; `done` gives each done day 1 point, `points` overrides a day's points. */
function days(
  done: string[],
  paused: string[] = [],
  points: Record<string, number> = {},
): DailyStreak['days'] {
  return ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'].map((date) => {
    const earned = points[date] ?? (done.includes(date) ? 1 : 0);
    return { date, done: earned > 0, points: earned, paused: paused.includes(date) };
  });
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
      pointsToday: 0,
      totalPoints: 0,
      dailyQuota: 5,
      days: [],
      timezone: 'UTC',
      ...streak,
    });
    TestBed.tick();
  }

  afterEach(() => http.verify());

  it('shows the last days with today marked, and no streak', () => {
    const el = render();
    answer(el, {
      currentStreak: 3,
      longestStreak: 8,
      doneToday: true,
      days: days(['2026-12-02', '2026-12-03', '2026-12-04'], ['2026-12-01']),
    });

    expect(el.textContent).not.toMatch(/streak/i);
    const squares = [...el.querySelectorAll('.days .day')];
    expect(squares.map((day) => day.classList.contains('done'))).toEqual([false, true, true, true]);
    expect(squares[0].classList).toContain('paused');
    expect(squares.at(-1)?.classList).toContain('today');
    // A day off in the four weeks: the legend explains it.
    expect(el.querySelector('.legend')?.textContent).toContain('Day off');
  });

  it("shows today's HP (habit points) out of the quota of 5, and the HP in all", () => {
    const el = render();
    answer(el, {
      pointsToday: 3,
      totalPoints: 42,
      days: days([], [], { '2026-12-03': 5, '2026-12-04': 3 }),
    });

    expect(el.querySelector('.points-today')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      '3/5 HP today',
    );
    expect(el.querySelector('.points-total')?.textContent?.trim()).toBe('42 HP in all');
    const meter = el.querySelector('[role="meter"]')!;
    expect(meter.getAttribute('aria-valuenow')).toBe('3');
    expect(meter.getAttribute('aria-valuemax')).toBe('5');
    expect(el.querySelectorAll('.meter .step.earned')).toHaveLength(3);
    expect(el.querySelector('.points-note')?.textContent).toContain('Tick off 2 more tasks');
    const squares = [...el.querySelectorAll<HTMLElement>('.days .day')];
    expect(squares[2].querySelector('.visually-hidden')?.textContent).toContain('5 HP');
    // Each box shows its date and the HP it earned, and names both on hover.
    expect(squares[2].getAttribute('title')).toContain('5 HP');
    expect(squares[2].querySelector('.date')?.textContent?.trim()).toBe('3');
    expect(squares[2].querySelector('.points')?.textContent?.trim()).toBe('5');
    expect(squares[2].classList).toContain('strong');
    expect(squares[0].querySelector('.points')).toBeNull();

    // The legend shows every shade from 1 HP to the goal, and no day off (there are none).
    const scale = [...el.querySelectorAll<HTMLElement>('.legend .scale .day')];
    expect(scale.map((step) => step.style.getPropertyValue('--fill'))).toEqual([
      '0.2',
      '0.4',
      '0.6',
      '0.8',
      '1',
    ]);
    expect(el.querySelector('.legend')?.textContent).not.toContain('Day off');
    expect(squares[2].style.getPropertyValue('--fill')).toBe('1');
    expect(squares[3].style.getPropertyValue('--fill')).toBe('0.6');
  });

  it('says the pet is full once the daily goal is reached', () => {
    const el = render();
    answer(el, { pointsToday: 5, totalPoints: 5 });

    expect(el.querySelectorAll('.meter .step.earned')).toHaveLength(5);
    expect(el.querySelector('.points-note')?.textContent).toContain(
      'Daily goal reached, your pet is full for today.',
    );
    expect(el.querySelector('svg.heart')!.classList).toContain('full');
  });

  it('offers Try again when the HP cannot load', () => {
    const el = render();
    http.expectOne(URL).flush(null, { status: 500, statusText: 'Server Error' });
    TestBed.tick();

    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      "couldn't load your habit points",
    );
    el.querySelector<HTMLButtonElement>('.retry')!.click();
    http.expectOne(URL).flush({
      currentStreak: 3,
      longestStreak: 3,
      doneToday: true,
      pointsToday: 1,
      totalPoints: 3,
      dailyQuota: 5,
      days: [],
      timezone: 'UTC',
    });
    TestBed.tick();
    expect(el.querySelector('.points-today')?.textContent).toContain('1/5 HP today');
  });
});
