import { describe, expect, it } from 'vitest';
import type { TaskRecord } from '../../shared/models/task.model';
import { RecurrenceService } from '../services/recurrence.service';
import { getNextOccurrence } from './next-occurrence.util';

const day = (date: Date) => date.toISOString().slice(0, 10);

// 2026-11-02 is a Monday.
describe('getNextOccurrence weekly', () => {
  it('moves a week ahead when no days are chosen', () => {
    expect(day(getNextOccurrence('2026-11-02', 'weekly'))).toBe('2026-11-09');
  });

  it('moves to the next chosen weekday', () => {
    // Mon, Wed, Fri
    expect(
      day(getNextOccurrence('2026-11-02', 'weekly', 'UTC', [1, 3, 5]))
    ).toBe('2026-11-04');
    expect(
      day(getNextOccurrence('2026-11-06', 'weekly', 'UTC', [1, 3, 5]))
    ).toBe('2026-11-09');
  });

  it('moves a week ahead when only the same weekday is chosen', () => {
    expect(day(getNextOccurrence('2026-11-02', 'weekly', 'UTC', [1]))).toBe(
      '2026-11-09'
    );
  });

  it('starts on a chosen day even when the due date is not one', () => {
    // Monday due date, repeats on Sundays.
    expect(day(getNextOccurrence('2026-11-02', 'weekly', 'UTC', [0]))).toBe(
      '2026-11-08'
    );
  });
});

describe('getNextOccurrence monthly', () => {
  it('moves to the next selected date, including another date in the same month', () => {
    expect(
      day(getNextOccurrence('2026-11-02', 'monthly', 'UTC', [1, 15]))
    ).toBe('2026-11-15');
    expect(
      day(getNextOccurrence('2026-11-15', 'monthly', 'UTC', [1, 15]))
    ).toBe('2026-12-01');
  });

  it('chooses the earliest upcoming date even when the rule is unsorted', () => {
    expect(
      day(getNextOccurrence('2026-11-02', 'monthly', 'UTC', [15, 1]))
    ).toBe('2026-11-15');
  });

  it('anchors every-other-month repeats to the current month', () => {
    const anchor = '2026-11-01';
    expect(
      day(getNextOccurrence('2026-12-01', 'monthly', 'UTC', [1], 2, anchor))
    ).toBe('2027-01-01');
    expect(
      day(getNextOccurrence('2027-01-01', 'monthly', 'UTC', [1], 2, anchor))
    ).toBe('2027-03-01');
  });

  it('uses the last day of the month, including leap years', () => {
    expect(day(getNextOccurrence('2026-01-30', 'monthly', 'UTC', [32]))).toBe(
      '2026-01-31'
    );
    expect(day(getNextOccurrence('2026-01-31', 'monthly', 'UTC', [32]))).toBe(
      '2026-02-28'
    );
    expect(day(getNextOccurrence('2028-02-28', 'monthly', 'UTC', [32]))).toBe(
      '2028-02-29'
    );
  });

  it('clamps a chosen 31st to short months without changing the rule', () => {
    expect(day(getNextOccurrence('2026-01-31', 'monthly', 'UTC', [31]))).toBe(
      '2026-02-28'
    );
    expect(day(getNextOccurrence('2026-02-28', 'monthly', 'UTC', [31]))).toBe(
      '2026-03-31'
    );
    expect(day(getNextOccurrence('2028-01-31', 'monthly', 'UTC', [31]))).toBe(
      '2028-02-29'
    );
    expect(day(getNextOccurrence('2028-02-29', 'monthly', 'UTC', [31]))).toBe(
      '2028-03-31'
    );
  });

  it('keeps date-only recurrence dates stable across time zones', () => {
    expect(
      day(getNextOccurrence('2026-11-02', 'weekly', 'America/Los_Angeles', [1]))
    ).toBe('2026-11-09');
  });
});

describe('RecurrenceService.createNextOccurrence', () => {
  const service = new RecurrenceService();
  const task = (overrides: Partial<TaskRecord>) =>
    ({
      id: 1,
      dueDate: new Date('2026-11-02T00:00:00.000Z'),
      recurrence: 'weekly',
      recurrenceDays: [1, 4],
      recurrenceEndDate: null,
      ...overrides,
    }) as TaskRecord;

  it('uses the chosen weekdays', () => {
    expect(service.createNextOccurrence(task({}))?.scheduledDate).toBe(
      '2026-11-05'
    );
  });

  it('uses the start date when a newly created occurrence has no due date', () => {
    expect(
      service.createNextOccurrence(
        task({
          recurrence: 'monthly',
          recurrenceDays: [1, 15],
          dueDate: null,
          scheduledDate: new Date('2026-11-02T00:00:00.000Z'),
        })
      )?.scheduledDate
    ).toBe('2026-11-15');
  });

  it('uses the saved month anchor for every-other-month occurrences', () => {
    const next = service.createNextOccurrence(
      task({
        recurrence: 'monthly',
        recurrenceDays: [1],
        recurrenceInterval: 2,
        recurrenceAnchorDate: new Date('2026-11-01T00:00:00.000Z'),
        dueDate: null,
        scheduledDate: new Date('2026-11-15T00:00:00.000Z'),
      })
    );

    expect(next?.scheduledDate).toBe('2027-01-01');
    expect(next?.dueDate).toBeNull();
  });

  it('stops once the next one would fall after the end date', () => {
    expect(
      service.createNextOccurrence(
        task({ recurrenceEndDate: new Date('2026-11-04T00:00:00.000Z') })
      )
    ).toBeNull();
  });

  it('keeps going up to and including the end date', () => {
    expect(
      service.createNextOccurrence(
        task({ recurrenceEndDate: new Date('2026-11-05T00:00:00.000Z') })
      )?.scheduledDate
    ).toBe('2026-11-05');
  });
});
