import type { RequestHandler } from 'express';
import { TaskNotFoundError } from '../task-crud/errors/task-not-found.error';
import { TaskArchivedError } from '../shared/errors/task-archived.error';
import type { TaskRecord } from '../shared/models/task.model';
import {
  TaskCannotBePostponedError,
  type TaskSchedulingService,
} from './task-scheduling.service';
import type { RescheduleRequest } from './utils/reschedule-dates.util';
import type {
  RecurrenceRuleInput,
  ScheduleTaskDateInput,
  TaskDueDateInput,
} from './task-scheduling.types';

export function createTaskSchedulingController(
  service: TaskSchedulingService
): {
  setScheduledDate: RequestHandler;
  setDueDate: RequestHandler;
  setRecurrence: RequestHandler;
  reschedule: RequestHandler;
  postponeDate: RequestHandler;
} {
  const respondToError = (
    error: unknown,
    res: Parameters<RequestHandler>[1],
    next: Parameters<RequestHandler>[2]
  ) => {
    if (error instanceof TaskNotFoundError) {
      res.status(404).json({ error: error.message });
      return;
    }
    if (error instanceof TaskCannotBePostponedError) {
      res
        .status(error.reason === 'series-ended' ? 409 : 400)
        .json({ error: error.message });
      return;
    }
    if (error instanceof TaskArchivedError) {
      res.status(409).json({ error: error.message });
      return;
    }
    next(error);
  };

  return {
    setScheduledDate: async (req, res, next) => {
      try {
        const task = res.locals.ownedTask as TaskRecord;
        const { scheduledDate } = res.locals.validated as ScheduleTaskDateInput;
        const result = await service.setScheduledDate(
          task,
          req.auth!.userId,
          scheduledDate ?? null
        );
        res.status(200).json(result);
      } catch (error) {
        respondToError(error, res, next);
      }
    },
    setDueDate: async (req, res, next) => {
      try {
        const task = res.locals.ownedTask as TaskRecord;
        const { dueDate } = res.locals.validated as TaskDueDateInput;
        const result = await service.setDueDate(
          task,
          req.auth!.userId,
          dueDate ?? null
        );
        res.status(200).json(result);
      } catch (error) {
        respondToError(error, res, next);
      }
    },
    setRecurrence: async (req, res, next) => {
      try {
        const task = res.locals.ownedTask as TaskRecord;
        const {
          recurrence,
          recurrenceDays,
          recurrenceInterval,
          recurrenceEndDate,
          scheduledDate,
        } = res.locals.validated as RecurrenceRuleInput;
        const result = await service.setRecurrence(
          task,
          req.auth!.userId,
          recurrence ?? null,
          {
            ...(recurrenceDays !== undefined ? { recurrenceDays } : {}),
            ...(recurrenceInterval !== undefined ? { recurrenceInterval } : {}),
            ...(recurrenceEndDate !== undefined ? { recurrenceEndDate } : {}),
            ...(scheduledDate !== undefined ? { scheduledDate } : {}),
          }
        );
        res.status(200).json(result);
      } catch (error) {
        respondToError(error, res, next);
      }
    },
    reschedule: async (req, res, next) => {
      try {
        const task = res.locals.ownedTask as TaskRecord;
        const request = res.locals.validated as RescheduleRequest;
        const result = await service.reschedule(
          task,
          req.auth!.userId,
          request
        );
        res.status(200).json(result);
      } catch (error) {
        respondToError(error, res, next);
      }
    },
    postponeDate: async (req, res, next) => {
      try {
        const task = res.locals.ownedTask as TaskRecord;
        res
          .status(200)
          .json(await service.postponeDate(task, req.auth!.userId));
      } catch (error) {
        respondToError(error, res, next);
      }
    },
  };
}
