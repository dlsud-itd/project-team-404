import type { RequestHandler } from 'express';
import type { TaskRecord } from '../shared/models/task.model';
import { TaskArchivedError } from '../shared/errors/task-archived.error';
import { TaskNotDueYetError } from '../shared/errors/task-not-due-yet.error';
import { toTaskModel } from '../shared/models/task.model';
import {
  InvalidTaskStatusError,
  InvalidTaskPriorityError,
  TaskNotFoundError,
} from './errors/task-crud.errors';
import type { TaskCrudService } from './task-crud.service';
import type {
  CreateTaskInput,
  ListTasksFilters,
  UpdateTaskInput,
} from './types/task-crud.types';

export function createTaskCrudController(service: TaskCrudService): {
  create: RequestHandler;
  list: RequestHandler;
  get: RequestHandler;
  update: RequestHandler;
  delete: RequestHandler;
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
    if (error instanceof InvalidTaskPriorityError) {
      res.status(400).json({
        code: 'invalid-priority',
        error: error.message,
      });
      return;
    }
    if (error instanceof InvalidTaskStatusError) {
      res.status(400).json({
        code: 'invalid-status',
        error: error.message,
      });
      return;
    }
    if (error instanceof TaskArchivedError) {
      res.status(409).json({ error: error.message });
      return;
    }
    if (error instanceof TaskNotDueYetError) {
      res.status(409).json({
        code: 'task-not-due',
        error: error.message,
        availableOn: error.availableOn,
      });
      return;
    }
    next(error);
  };

  return {
    create: async (req, res, next) => {
      try {
        const task = await service.create(
          req.auth!.userId,
          res.locals.validated as CreateTaskInput
        );
        res.status(201).json(task);
      } catch (error) {
        respondToError(error, res, next);
      }
    },
    list: async (req, res, next) => {
      try {
        const tasks = await service.list(
          req.auth!.userId,
          res.locals.validated as ListTasksFilters
        );
        res.status(200).json(tasks);
      } catch (error) {
        respondToError(error, res, next);
      }
    },
    get: (_req, res, next) => {
      try {
        res.status(200).json(toTaskModel(res.locals.ownedTask as TaskRecord));
      } catch (error) {
        next(error);
      }
    },
    update: async (req, res, next) => {
      try {
        const task = await service.update(
          res.locals.ownedTask as TaskRecord,
          req.auth!.userId,
          res.locals.validated as UpdateTaskInput
        );
        res.status(200).json({
          id: task.id,
          isDone: task.isDone,
          doneAt: task.doneAt,
          position: task.position,
          updatedAt: task.updatedAt.toISOString(),
          statusId: task.statusId,
          status: task.status
            ? {
                id: task.status.id,
                name: task.status.name,
                color: task.status.color,
                category: task.status.category,
              }
            : null,
        });
      } catch (error) {
        respondToError(error, res, next);
      }
    },
    delete: async (req, res, next) => {
      try {
        await service.delete(
          res.locals.ownedTask as TaskRecord,
          req.auth!.userId
        );
        res.status(200).json({ message: 'Task deleted successfully' });
      } catch (error) {
        respondToError(error, res, next);
      }
    },
  };
}
