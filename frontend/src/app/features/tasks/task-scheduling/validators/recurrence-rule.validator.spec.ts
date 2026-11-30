import { FormControl, FormGroup } from '@angular/forms';
import { recurrenceRuleValidator } from './recurrence-rule.validator';

describe('recurrenceRuleValidator', () => {
  const validate = (
    recurrence: string,
    rule: {
      days?: number[];
      interval?: number;
      intervalCustom?: boolean;
      ends?: string;
      endDate?: string;
      startDate?: string;
    } = {},
  ) =>
    recurrenceRuleValidator(
      new FormGroup({
        recurrence: new FormControl(recurrence),
        recurrenceDays: new FormControl(rule.days ?? []),
        recurrenceInterval: new FormControl(rule.interval ?? 1),
        recurrenceIntervalCustom: new FormControl(rule.intervalCustom ?? false),
        recurrenceEnds: new FormControl(rule.ends ?? 'never'),
        recurrenceEndDate: new FormControl(rule.endDate ?? ''),
        scheduledDate: new FormControl(rule.startDate ?? '2026-11-05'),
      }),
    );

  it('needs at least one day for weekly and monthly repeats', () => {
    expect(validate('weekly')).toEqual({ recurrenceDaysRequired: true });
    expect(validate('weekly', { days: [1] })).toBeNull();
    expect(validate('monthly')).toEqual({ recurrenceDaysRequired: true });
    expect(validate('monthly', { days: [1] })).toBeNull();
  });

  it('does not need days for daily repeats', () => {
    expect(validate('daily')).toBeNull();
    expect(validate('monthly')).toEqual({ recurrenceDaysRequired: true });
    expect(validate('monthly', { days: [1] })).toBeNull();
  });

  it('needs an end date when the repeat ends on a date', () => {
    expect(validate('daily', { ends: 'date' })).toEqual({ recurrenceEndDateRequired: true });
    expect(validate('daily', { ends: 'date', endDate: '2026-12-31' })).toBeNull();
  });

  it('rejects an end date before the start date, but allows the start date itself', () => {
    expect(validate('daily', { ends: 'date', endDate: '2026-11-04' })).toEqual({
      recurrenceEndBeforeStartDate: true,
    });
    expect(validate('daily', { ends: 'date', endDate: '2026-11-05' })).toBeNull();
  });

  it('ignores a leftover end date when the repeat never ends', () => {
    expect(validate('daily', { ends: 'never', endDate: '2026-01-01' })).toBeNull();
  });

  it('checks nothing for a task that does not repeat', () => {
    expect(validate('none', { ends: 'date' })).toBeNull();
  });

  it('allows monthly intervals of one or two, or custom intervals from two through eleven', () => {
    expect(validate('monthly', { days: [15], interval: 2 })).toBeNull();
    expect(validate('monthly', { days: [15], interval: 3, intervalCustom: true })).toBeNull();
    expect(validate('monthly', { days: [15], interval: 11, intervalCustom: true })).toBeNull();
    expect(validate('monthly', { days: [15], interval: 1, intervalCustom: true })).toEqual({
      recurrenceIntervalInvalid: true,
    });
    expect(validate('monthly', { days: [15], interval: 12, intervalCustom: true })).toEqual({
      recurrenceIntervalInvalid: true,
    });
  });
});
