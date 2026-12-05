import type { NextFunction, Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import type { OverdueTasksService } from './overdue-tasks.service';
import { createOverdueTasksController } from './overdue-tasks.controller';

function context(validated: unknown = {}) {
  const req = { auth: { userId: 'owner-1' } } as Request;
  const res = {
    locals: { validated },
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  } as unknown as Response;
  const next = vi.fn() as NextFunction;
  return { req, res, next };
}

describe('OverdueTasksController', () => {
  it('returns the service results in the tasks response shape', async () => {
    const tasks = [{ id: 21, title: 'Review sprint plan' }];
    const service = {
      list: vi.fn().mockResolvedValue(tasks),
    } as unknown as OverdueTasksService;
    const controller = createOverdueTasksController(service);
    const { req, res, next } = context({});

    await controller.list(req, res, next);

    expect(service.list).toHaveBeenCalledWith('owner-1');
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({ tasks });
    expect(next).not.toHaveBeenCalled();
  });

  it('passes a supplied reference time to the service', async () => {
    const service = {
      list: vi.fn().mockResolvedValue([]),
    } as unknown as OverdueTasksService;
    const controller = createOverdueTasksController(service);
    const { req, res, next } = context({
      asOf: '2026-12-05T05:05:25.419Z',
    });

    await controller.list(req, res, next);

    expect(service.list).toHaveBeenCalledWith(
      'owner-1',
      new Date('2026-12-05T05:05:25.419Z')
    );
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('forwards service errors to the error middleware', async () => {
    const error = new Error('Database unavailable');
    const service = {
      list: vi.fn().mockRejectedValue(error),
    } as unknown as OverdueTasksService;
    const controller = createOverdueTasksController(service);
    const { req, res, next } = context({});

    await controller.list(req, res, next);

    expect(next).toHaveBeenCalledWith(error);
    expect(res.status).not.toHaveBeenCalled();
  });
});
