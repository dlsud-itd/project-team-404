import { describe, expect, it } from 'vitest';
import {
  currentConsecutiveDates,
  longestConsecutiveDates,
  streakDates,
  type StreakPauseCalendar,
} from './streak.util';

describe('streak pauses', () => {
  it('ignores completions and missed occurrences during a vacation', () => {
    const calendar: StreakPauseCalendar = {
      daysOff: [],
      vacationPeriods: [{ startedOn: '2026-12-01', endedOn: '2026-12-03' }],
    };
    const dates = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03'];

    expect(streakDates(dates, calendar)).toEqual(['2026-11-30', '2026-12-03']);
    expect(longestConsecutiveDates(dates, 'daily', 1, calendar)).toBe(2);
    expect(
      currentConsecutiveDates(
        dates,
        '2026-12-04',
        { recurrence: 'daily' },
        calendar
      )
    ).toBe(2);
  });

  it('pauses streaks on selected weekdays without counting completions that day', () => {
    const calendar: StreakPauseCalendar = {
      daysOff: [7],
      vacationPeriods: [],
    };
    const dates = ['2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30'];

    expect(streakDates(dates, calendar)).toEqual([
      '2026-11-27',
      '2026-11-28',
      '2026-11-30',
    ]);
    expect(longestConsecutiveDates(dates, 'daily', 1, calendar)).toBe(3);
    expect(
      currentConsecutiveDates(
        dates,
        '2026-12-01',
        { recurrence: 'daily' },
        calendar
      )
    ).toBe(3);
  });

  it('still breaks a streak after a missed active day', () => {
    expect(
      currentConsecutiveDates(['2026-11-29'], '2026-12-01', {
        recurrence: 'daily',
      })
    ).toBe(0);
  });
});
