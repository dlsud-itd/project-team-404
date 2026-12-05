import type { RequestHandler } from 'express';
import type { OverdueTasksService } from './overdue-tasks.service';

export function createOverdueTasksController(service: OverdueTasksService): {
  list: RequestHandler;
} {
  return {
    list: async (req, res, next) => {
      try {
        const { asOf } = res.locals.validated as { asOf?: string };
        const tasks = asOf
          ? await service.list(req.auth!.userId, new Date(asOf))
          : await service.list(req.auth!.userId);
        res.status(200).json({ tasks });
      } catch (error) {
        next(error);
      }
    },
  };
}
