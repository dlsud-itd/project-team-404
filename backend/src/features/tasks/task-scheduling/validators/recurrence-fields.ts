import { z } from 'zod';

export const taskRecurrenceField = z
  .enum(['none', 'daily', 'weekly', 'monthly'])
  .nullable()
  .optional();

/** Weekdays for weekly rules or month-days 1–28 / 32 (last day) for monthly rules. */
export const recurrenceDaysField = z
  .array(z.number().int())
  .max(31)
  .transform((days) => [...new Set(days)].sort((a, b) => a - b))
  .optional();

export const recurrenceIntervalField = z
  .number()
  .int()
  .min(1)
  .max(11)
  .optional();

export const recurrenceScheduledDateField = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .nullable()
  .optional();

/** YYYY-MM-DD, or null to repeat forever. */
export const recurrenceEndDateField = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .nullable()
  .optional();

type RecurrenceRuleFields = {
  recurrence?: 'none' | 'daily' | 'weekly' | 'monthly' | null;
  recurrenceDays?: number[];
  recurrenceInterval?: number;
  recurrenceEndDate?: string | null;
  dueDate?: string | null;
  scheduledDate?: string | null;
};

/**
 * Days and an end date only make sense with the repeat they belong to, so a body that sets
 * them must also say how the task repeats.
 */
export function checkRecurrenceRule(
  value: RecurrenceRuleFields,
  ctx: z.RefinementCtx
): void {
  const {
    recurrence,
    recurrenceDays,
    recurrenceInterval,
    recurrenceEndDate,
    dueDate,
    scheduledDate,
  } = value;

  const daysForUnsupportedRule =
    Boolean(recurrenceDays?.length) &&
    recurrence !== 'weekly' &&
    recurrence !== 'monthly';
  const invalidDays =
    recurrence === 'weekly'
      ? recurrenceDays?.some((day) => day < 0 || day > 6)
      : recurrence === 'monthly'
        ? recurrenceDays?.some((day) => ![1, 15, 32].includes(day))
        : false;
  if (daysForUnsupportedRule || invalidDays) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['recurrenceDays'],
      message: daysForUnsupportedRule
        ? 'Recurrence days need a weekly or monthly recurrence'
        : 'Recurrence days are outside the allowed range for this recurrence',
    });
  }
  if (
    recurrenceInterval !== undefined &&
    recurrenceInterval > 1 &&
    recurrence !== 'monthly'
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['recurrenceInterval'],
      message:
        'A recurrence interval greater than one requires monthly recurrence',
    });
  }
  if (recurrenceEndDate && (!recurrence || recurrence === 'none')) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['recurrenceEndDate'],
      message: 'A recurrence end date needs a repeating task',
    });
  }
  const startDate = scheduledDate ?? dueDate;
  if (recurrenceEndDate && startDate && recurrenceEndDate < startDate) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['recurrenceEndDate'],
      message: 'The recurrence end date cannot be before the start date',
    });
  }
}
