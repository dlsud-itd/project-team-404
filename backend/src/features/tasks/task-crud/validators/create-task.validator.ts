import { z } from 'zod';
import { checkDateRange } from './date-range.validator';
import {
  checkRecurrenceRule,
  recurrenceDaysField,
  recurrenceEndDateField,
  recurrenceIntervalField,
  taskRecurrenceField,
} from '../../task-scheduling/validators/recurrence-fields';

const taskTitle = z.string().trim().min(1).max(200);
const taskDescription = z.string().trim().max(1000).nullable().optional();
const taskProjectId = z.number().int().positive().nullable().optional();
const taskDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .nullable()
  .optional();
const taskPriority = z.enum(['low', 'medium', 'high']).optional();
const taskPriorityId = z.coerce.number().int().positive().optional();

export const createTaskValidator = z
  .object({
    title: taskTitle,
    description: taskDescription,
    projectId: taskProjectId,
    statusId: z.number().int().positive().nullable().optional(),
    scheduledDate: taskDate,
    dueDate: taskDate,
    recurrence: taskRecurrenceField,
    recurrenceDays: recurrenceDaysField,
    recurrenceInterval: recurrenceIntervalField,
    recurrenceEndDate: recurrenceEndDateField,
    priority: taskPriority,
    priorityId: taskPriorityId,
    isDone: z.boolean().optional(),
    doneAt: z.string().datetime({ offset: true }).nullable().optional(),
  })
  .strict()
  .superRefine(checkRecurrenceRule)
  .superRefine(checkDateRange);
