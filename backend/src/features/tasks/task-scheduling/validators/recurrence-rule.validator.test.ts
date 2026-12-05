import { describe, expect, it } from 'vitest';
import { createTaskValidator } from '../../task-crud/validators/create-task.validator';
import { recurrenceRuleValidator } from './recurrence-rule.validator';

describe('recurrenceRuleValidator', () => {
  it('accepts a weekly repeat on chosen days, sorted and without repeats', () => {
    expect(
      recurrenceRuleValidator.parse({
        recurrence: 'weekly',
        recurrenceDays: [5, 1, 3, 1],
        recurrenceEndDate: '2026-12-31',
      })
    ).toEqual({
      recurrence: 'weekly',
      recurrenceDays: [1, 3, 5],
      recurrenceEndDate: '2026-12-31',
    });
  });

  it('accepts a repeat that never ends', () => {
    expect(
      recurrenceRuleValidator.parse({
        recurrence: 'daily',
        recurrenceEndDate: null,
      })
    ).toEqual({ recurrence: 'daily', recurrenceEndDate: null });
  });

  it('rejects days outside Sunday (0) to Saturday (6)', () => {
    expect(() =>
      recurrenceRuleValidator.parse({
        recurrence: 'weekly',
        recurrenceDays: [7],
      })
    ).toThrow();
    expect(() =>
      recurrenceRuleValidator.parse({
        recurrence: 'weekly',
        recurrenceDays: [-1],
      })
    ).toThrow();
  });

  it('accepts any month day through the last day with an interval', () => {
    expect(
      recurrenceRuleValidator.parse({
        recurrence: 'monthly',
        recurrenceDays: [15, 1, 15],
        recurrenceInterval: 2,
      })
    ).toEqual({
      recurrence: 'monthly',
      recurrenceDays: [1, 15],
      recurrenceInterval: 2,
    });
    expect(
      recurrenceRuleValidator.parse({
        recurrence: 'monthly',
        recurrenceDays: [32],
      })
    ).toEqual({ recurrence: 'monthly', recurrenceDays: [32] });
    expect(
      recurrenceRuleValidator.parse({
        recurrence: 'monthly',
        recurrenceDays: [31, 24],
      })
    ).toEqual({ recurrence: 'monthly', recurrenceDays: [24, 31] });
    expect(() =>
      recurrenceRuleValidator.parse({
        recurrence: 'monthly',
        recurrenceDays: [0],
      })
    ).toThrow();
    expect(() =>
      recurrenceRuleValidator.parse({
        recurrence: 'monthly',
        recurrenceDays: [33],
      })
    ).toThrow();
  });

  it('rejects days without a weekly repeat', () => {
    expect(() =>
      recurrenceRuleValidator.parse({
        recurrence: 'daily',
        recurrenceDays: [1],
      })
    ).toThrow(/weekly/);
    expect(() =>
      recurrenceRuleValidator.parse({ recurrenceDays: [1] })
    ).toThrow();
  });

  it('rejects an end date on a task that does not repeat', () => {
    expect(() =>
      recurrenceRuleValidator.parse({
        recurrence: 'none',
        recurrenceEndDate: '2026-12-31',
      })
    ).toThrow(/recurrence end date/);
  });

  it('rejects a malformed end date', () => {
    expect(() =>
      recurrenceRuleValidator.parse({
        recurrence: 'weekly',
        recurrenceEndDate: '12/31/2026',
      })
    ).toThrow();
  });

  it('allows intervals from one through eleven only for monthly repeats', () => {
    expect(
      recurrenceRuleValidator.parse({
        recurrence: 'monthly',
        recurrenceInterval: 11,
      }).recurrenceInterval
    ).toBe(11);
    expect(() =>
      recurrenceRuleValidator.parse({
        recurrence: 'weekly',
        recurrenceInterval: 2,
      })
    ).toThrow(/monthly recurrence/);
    expect(() =>
      recurrenceRuleValidator.parse({
        recurrence: 'monthly',
        recurrenceInterval: 12,
      })
    ).toThrow();
  });
});

describe('createTaskValidator recurrence rule', () => {
  it('rejects a repeat end date before the start date', () => {
    expect(() =>
      createTaskValidator.parse({
        title: 'Gym',
        scheduledDate: '2026-11-10',
        recurrence: 'weekly',
        recurrenceDays: [1],
        recurrenceEndDate: '2026-11-09',
      })
    ).toThrow(/before the start date/);
  });

  it('accepts a repeat end date on the start date without a due date', () => {
    expect(
      createTaskValidator.parse({
        title: 'Gym',
        scheduledDate: '2026-11-10',
        recurrence: 'weekly',
        recurrenceDays: [2],
        recurrenceEndDate: '2026-11-10',
      })
    ).toMatchObject({ recurrenceDays: [2], recurrenceEndDate: '2026-11-10' });
  });
});
