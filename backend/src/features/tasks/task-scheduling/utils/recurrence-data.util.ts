export type RecurrenceRuleInput = {
  recurrence?: 'none' | 'daily' | 'weekly' | 'monthly' | null;
  recurrenceDays?: number[];
  recurrenceInterval?: number;
  recurrenceEndDate?: string | null;
  recurrenceAnchorDate?: Date | null;
};

/**
 * The columns to write for a recurrence change. Fields left out are left alone, except that
 * leaving weekly/monthly clears recurrence days and turning repeats off also clears the end date.
 */
export function toRecurrenceData(input: RecurrenceRuleInput) {
  const {
    recurrence,
    recurrenceDays,
    recurrenceInterval,
    recurrenceEndDate,
    recurrenceAnchorDate,
  } = input;
  const data: {
    recurrence?: 'none' | 'daily' | 'weekly' | 'monthly';
    recurrenceDays?: number[];
    recurrenceInterval?: number;
    recurrenceEndDate?: Date | null;
    recurrenceAnchorDate?: Date | null;
  } = {};

  if (recurrence !== undefined) data.recurrence = recurrence ?? 'none';
  if (recurrenceDays !== undefined) data.recurrenceDays = recurrenceDays;
  if (recurrenceInterval !== undefined)
    data.recurrenceInterval = recurrenceInterval;
  if (recurrenceEndDate !== undefined) {
    data.recurrenceEndDate = recurrenceEndDate
      ? new Date(`${recurrenceEndDate}T00:00:00.000Z`)
      : null;
  }
  if (recurrenceAnchorDate !== undefined) {
    data.recurrenceAnchorDate = recurrenceAnchorDate;
  }

  if (
    recurrence !== undefined &&
    recurrence !== 'weekly' &&
    recurrence !== 'monthly'
  )
    data.recurrenceDays = [];
  if (recurrence !== undefined && (recurrence ?? 'none') === 'none') {
    data.recurrenceEndDate = null;
    data.recurrenceInterval = 1;
    data.recurrenceAnchorDate = null;
  }
  return data;
}
