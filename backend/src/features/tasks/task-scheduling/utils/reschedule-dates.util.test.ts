import { describe, expect, it } from 'vitest';
import {
  rescheduleDates,
  type RescheduleSource,
} from './reschedule-dates.util';

const day = (key: string) => new Date(`${key}T00:00:00.000Z`);

const oneOff: RescheduleSource = {
  recurrence: 'none',
  recurrenceDays: [],
  recurrenceEndDate: null,
  scheduledDate: day('2026-12-01'),
};

const weekly: RescheduleSource = {
  recurrence: 'weekly',
  recurrenceDays: [1, 4], // Monday and Thursday
  recurrenceEndDate: null,
  scheduledDate: day('2026-12-03'), // a Thursday
};

describe('rescheduleDates', () => {
  it('moves a one-off task’s end date and keeps an earlier start', () => {
    expect(
      rescheduleDates(oneOff, { date: '2026-12-10' }, '2026-12-03')
    ).toEqual({
      ok: true,
      scheduledDate: '2026-12-01',
      dueDate: '2026-12-10',
    });
  });

  it('pulls a one-off task’s start back when it would fall after the new end', () => {
    const task = { ...oneOff, scheduledDate: day('2026-12-20') };
    expect(rescheduleDates(task, { date: '2026-12-04' }, '2026-12-03')).toEqual(
      {
        ok: true,
        scheduledDate: '2026-12-04',
        dueDate: '2026-12-04',
      }
    );
  });

  it('moves a repeating task’s occurrence date', () => {
    expect(
      rescheduleDates(weekly, { date: '2026-12-04' }, '2026-12-03')
    ).toEqual({
      ok: true,
      scheduledDate: '2026-12-04',
      dueDate: null,
    });
  });

  it('postpones a weekly task to its next chosen weekday', () => {
    expect(rescheduleDates(weekly, { postpone: true }, '2026-12-03')).toEqual({
      ok: true,
      scheduledDate: '2026-12-07',
      dueDate: null,
    });
  });

  it('postpones an overdue occurrence past today', () => {
    const task = { ...weekly, scheduledDate: day('2026-11-23') };
    expect(
      rescheduleDates(task, { postpone: true }, '2026-12-03')
    ).toMatchObject({
      scheduledDate: '2026-12-07',
    });
  });

  it('postpones a monthly task to the next month', () => {
    const task: RescheduleSource = {
      recurrence: 'monthly',
      recurrenceDays: [15],
      recurrenceInterval: 1,
      recurrenceAnchorDate: day('2026-10-01'),
      recurrenceEndDate: null,
      scheduledDate: day('2026-12-15'),
    };
    expect(
      rescheduleDates(task, { postpone: true }, '2026-12-03')
    ).toMatchObject({
      scheduledDate: '2027-01-15',
    });
  });

  it('refuses to postpone past the end of the series', () => {
    const task = { ...weekly, recurrenceEndDate: day('2026-12-05') };
    expect(rescheduleDates(task, { postpone: true }, '2026-12-03')).toEqual({
      ok: false,
      reason: 'series-ended',
    });
  });

  it('refuses to postpone a one-off task', () => {
    expect(rescheduleDates(oneOff, { postpone: true }, '2026-12-03')).toEqual({
      ok: false,
      reason: 'not-recurring',
    });
  });
});
