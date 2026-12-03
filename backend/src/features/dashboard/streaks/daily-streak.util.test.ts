import { describe, expect, it } from 'vitest';
import { dailyStreakSummary } from './daily-streak.util';

const NO_PAUSES = { daysOff: [], vacationPeriods: [] };
const TODAY = '2026-12-04';

describe('dailyStreakSummary', () => {
  it('counts consecutive days with at least one task done, through today', () => {
    const summary = dailyStreakSummary(
      ['2026-12-02', '2026-12-02', '2026-12-03', '2026-12-04'],
      TODAY,
      NO_PAUSES
    );

    expect(summary.currentStreak).toBe(3);
    expect(summary.doneToday).toBe(true);
  });

  it('keeps the streak alive today until midnight, counting through yesterday', () => {
    const summary = dailyStreakSummary(
      ['2026-12-01', '2026-12-02', '2026-12-03'],
      TODAY,
      NO_PAUSES
    );

    expect(summary.currentStreak).toBe(3);
    expect(summary.doneToday).toBe(false);
  });

  it('breaks the streak once a whole day passes with nothing done', () => {
    const summary = dailyStreakSummary(
      ['2026-11-28', '2026-11-29', '2026-11-30', '2026-12-02'],
      TODAY,
      NO_PAUSES
    );

    expect(summary.currentStreak).toBe(0);
    expect(summary.longestStreak).toBe(3);
  });

  it('skips days off without breaking the streak', () => {
    // Dec 3, 2026 is a Thursday (4); it is a day off.
    const summary = dailyStreakSummary(
      ['2026-12-01', '2026-12-02', '2026-12-04'],
      TODAY,
      {
        daysOff: [4],
        vacationPeriods: [],
      }
    );

    expect(summary.currentStreak).toBe(3);
    expect(summary.days.at(-2)).toEqual({
      date: '2026-12-03',
      done: false,
      paused: true,
    });
  });

  it('lists the last days ending today, oldest first', () => {
    const summary = dailyStreakSummary(['2026-12-04'], TODAY, NO_PAUSES, 7);

    expect(summary.days.map((day) => day.date)).toEqual([
      '2026-11-28',
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
    ]);
    expect(summary.days.at(-1)?.done).toBe(true);
  });
});
