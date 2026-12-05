import { describe, expect, it } from 'vitest';
import type { OccurrenceSource } from './task-occurrences.util';
import { listOccurrences, nextOccurrence } from './task-occurrences.util';

const day = (value: string) => new Date(`${value}T00:00:00.000Z`);

function task(overrides: Partial<OccurrenceSource>): OccurrenceSource {
  return {
    scheduledDate: null,
    dueDate: day('2026-12-03'),
    recurrence: 'daily',
    recurrenceDays: [],
    recurrenceInterval: 1,
    recurrenceAnchorDate: null,
    recurrenceEndDate: null,
    ...overrides,
  };
}

describe('listOccurrences', () => {
  it('returns nothing for a one-off task', () => {
    expect(
      listOccurrences(task({ recurrence: 'none' }), '2026-12-01', '2026-12-31')
    ).toEqual([]);
  });

  it('lists every day of a daily repeat from its next date to the window end', () => {
    const dates = listOccurrences(task({}), '2026-12-01', '2026-12-31');
    expect(dates[0]).toBe('2026-12-03');
    expect(dates.at(-1)).toBe('2026-12-31');
    expect(dates).toHaveLength(29);
  });

  it('lists only the chosen weekdays of a weekly repeat', () => {
    // 2026-12-07 is a Monday; repeat on Mon, Wed, Fri.
    const dates = listOccurrences(
      task({
        dueDate: day('2026-12-07'),
        recurrence: 'weekly',
        recurrenceDays: [1, 3, 5],
      }),
      '2026-12-07',
      '2026-12-13'
    );
    expect(dates).toEqual(['2026-12-07', '2026-12-09', '2026-12-11']);
  });

  it('lists the 1st of every month for a monthly repeat', () => {
    const dates = listOccurrences(
      task({
        dueDate: day('2026-12-01'),
        recurrence: 'monthly',
        recurrenceDays: [1],
        recurrenceAnchorDate: day('2026-12-01'),
      }),
      '2026-12-01',
      '2027-03-31'
    );
    expect(dates).toEqual([
      '2026-12-01',
      '2027-01-01',
      '2027-02-01',
      '2027-03-01',
    ]);
  });

  it('stops at the repeat end date', () => {
    const dates = listOccurrences(
      task({ recurrenceEndDate: day('2026-12-05') }),
      '2026-12-01',
      '2026-12-31'
    );
    expect(dates).toEqual(['2026-12-03', '2026-12-04', '2026-12-05']);
  });

  it('starts inside the window when the next date is before it', () => {
    const dates = listOccurrences(
      task({ dueDate: day('2026-11-28') }),
      '2026-12-01',
      '2026-12-03'
    );
    expect(dates).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
  });
});

describe('nextOccurrence', () => {
  it('is the due date, or the start date when there is no due date', () => {
    expect(nextOccurrence(task({}))).toBe('2026-12-03');
    expect(
      nextOccurrence(task({ dueDate: null, scheduledDate: day('2026-12-09') }))
    ).toBe('2026-12-09');
  });

  it('is null for a one-off task', () => {
    expect(nextOccurrence(task({ recurrence: 'none' }))).toBeNull();
  });
});
