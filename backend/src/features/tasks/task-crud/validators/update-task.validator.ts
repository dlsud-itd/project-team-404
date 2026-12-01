import { z } from 'zod';
import { checkDateRange } from './date-range.validator';
import {
  checkRecurrenceRule,
  recurrenceDaysField,
  recurrenceEndDateField,
  recurrenceIntervalField,
  taskRecurrenceField,
} from '../../task-scheduling/validators/recurrence-fields';

const taskPriorityId = z.coerce.number().int().positive().optional();

export const updateTaskValidator = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    description: z.string().trim().max(1000).nullable().optional(),
    projectId: z.number().int().positive().nullable().optional(),
    statusId: z.number().int().positive().nullable().optional(),
    scheduledDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable()
      .optional(),
    dueDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable()
      .optional(),
    recurrence: taskRecurrenceField,
    recurrenceDays: recurrenceDaysField,
    recurrenceInterval: recurrenceIntervalField,
    recurrenceEndDate: recurrenceEndDateField,
    priority: z.enum(['low', 'medium', 'high']).optional(),
    priorityId: taskPriorityId,
    isDone: z.boolean().optional(),
    doneAt: z.string().datetime({ offset: true }).nullable().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one task field must be provided',
  })
  .superRefine(checkRecurrenceRule)
  .superRefine(checkDateRange);
