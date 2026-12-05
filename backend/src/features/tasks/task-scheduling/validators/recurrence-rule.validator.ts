import { z } from 'zod';
import {
  checkRecurrenceRule,
  recurrenceDaysField,
  recurrenceEndDateField,
  recurrenceIntervalField,
  recurrenceScheduledDateField,
  taskRecurrenceField,
} from './recurrence-fields';

export const recurrenceRuleValidator = z
  .object({
    recurrence: taskRecurrenceField,
    recurrenceDays: recurrenceDaysField,
    recurrenceInterval: recurrenceIntervalField,
    recurrenceEndDate: recurrenceEndDateField,
    scheduledDate: recurrenceScheduledDateField,
  })
  .strict()
  .superRefine(checkRecurrenceRule);
