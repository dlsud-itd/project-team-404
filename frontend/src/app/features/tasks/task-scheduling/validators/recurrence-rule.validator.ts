import type { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/**
 * Checks recurrence selections and ensures a repeat end date is not before its start date.
 */
export const recurrenceRuleValidator: ValidatorFn = (
  group: AbstractControl,
): ValidationErrors | null => {
  const recurrence: unknown = group.get('recurrence')?.value;
  const days: unknown = group.get('recurrenceDays')?.value;
  const ends: unknown = group.get('recurrenceEnds')?.value;
  const endDate: unknown = group.get('recurrenceEndDate')?.value;
  const startDate: unknown = group.get('scheduledDate')?.value;
  const interval: unknown = group.get('recurrenceInterval')?.value;
  const intervalCustom: unknown = group.get('recurrenceIntervalCustom')?.value;

  if (recurrence === 'none') return null;

  const errors: ValidationErrors = {};
  if (
    recurrence === 'monthly' &&
    (typeof interval !== 'number' ||
      !Number.isInteger(interval) ||
      (intervalCustom === true ? interval <= 1 || interval >= 12 : interval < 1 || interval > 2))
  ) {
    errors['recurrenceIntervalInvalid'] = true;
  } else if (recurrence !== 'monthly' && interval !== 1) {
    errors['recurrenceIntervalInvalid'] = true;
  }
  if (
    (recurrence === 'weekly' || recurrence === 'monthly') &&
    !(Array.isArray(days) && days.length)
  ) {
    errors['recurrenceDaysRequired'] = true;
  }
  if (ends === 'date') {
    if (!endDate) errors['recurrenceEndDateRequired'] = true;
    else if (typeof startDate === 'string' && startDate && String(endDate) < startDate) {
      errors['recurrenceEndBeforeStartDate'] = true;
    }
  }
  return Object.keys(errors).length ? errors : null;
};
