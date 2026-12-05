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
      points: 0,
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

  it('earns a point per task, up to the quota of 5 a day', () => {
    const summary = dailyStreakSummary(
      [
        ...Array<string>(7).fill('2026-12-03'),
        ...Array<string>(2).fill('2026-12-04'),
      ],
      TODAY,
      NO_PAUSES
    );

    expect(summary.dailyQuota).toBe(5);
    expect(summary.days.at(-2)?.points).toBe(5);
    expect(summary.pointsToday).toBe(2);
    expect(summary.totalPoints).toBe(7);
  });

  it('still earns points on a day off', () => {
    const summary = dailyStreakSummary(['2026-12-03'], TODAY, {
      daysOff: [4],
      vacationPeriods: [],
    });

    expect(summary.totalPoints).toBe(1);
    expect(summary.days.at(-2)).toMatchObject({ points: 1, paused: true });
  });

  it('ignores dates after today', () => {
    const summary = dailyStreakSummary(['2026-12-05'], TODAY, NO_PAUSES);

    expect(summary.totalPoints).toBe(0);
    expect(summary.currentStreak).toBe(0);
  });
});
