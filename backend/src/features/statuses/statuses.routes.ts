import { Router } from 'express';
import type { SessionService } from '../auth/session/session.service';
import { requireAuth } from '../auth/session/middleware/require-auth.middleware';
import { validateRequest } from '../../shared/middleware/validate-request.middleware';
import { prisma } from '../../shared/db/prisma.client';
import { z } from 'zod';

const statusName = z.string().trim().min(1).max(50);
const statusBody = z
  .object({
    name: statusName,
    color: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .nullable()
      .optional(),
  })
  .strict();
const statusIdParam = z.object({
  statusId: z.coerce.number().int().positive(),
});

export function createStatusesRouter(sessionService: SessionService): Router {
  const router = Router();
  const auth = requireAuth(sessionService);

  router.get('/', auth, async (req, res, next) => {
    try {
      const isArchived = req.query.isArchived === 'true';
      const statuses = await prisma.taskStatus.findMany({
        where: {
          userId: req.auth!.userId,
          archivedAt: isArchived ? { not: null } : null,
        },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        include: { _count: { select: { tasks: true } } },
      });
      res.status(200).json(
        statuses.map((status) => ({
          id: status.id,
          name: status.name,
          color: status.color,
          sortOrder: status.sortOrder,
          taskCount: status._count.tasks,
          isArchived: status.archivedAt !== null,
          archivedAt: status.archivedAt,
        }))
      );
    } catch (error) {
      next(error);
    }
  });

  router.post(
    '/',
    auth,
    validateRequest(statusBody, 'body', 'Invalid status details'),
    async (req, res, next) => {
      try {
        const input = res.locals.validated as z.infer<typeof statusBody>;
        const last = await prisma.taskStatus.findFirst({
          where: { userId: req.auth!.userId },
          orderBy: [{ sortOrder: 'desc' }, { id: 'desc' }],
          select: { sortOrder: true },
        });
        const status = await prisma.taskStatus.create({
          data: {
            userId: req.auth!.userId,
            name: input.name,
            color: input.color ?? null,
            sortOrder: (last?.sortOrder ?? -1) + 1,
          },
        });
        res.status(201).json({ ...status, taskCount: 0, isArchived: false });
      } catch (error) {
        if (isUniqueError(error))
          res
            .status(409)
            .json({
              code: 'status-name-taken',
              error: 'Status name already exists.',
            });
        else next(error);
      }
    }
  );

  router.put(
    '/:statusId',
    auth,
    validateRequest(statusIdParam, 'params', 'Invalid status ID'),
    validateRequest(statusBody.partial(), 'body', 'Invalid status update'),
    async (req, res, next) => {
      try {
        const { statusId } = statusIdParam.parse(req.params);
        const input = req.body as Partial<z.infer<typeof statusBody>>;
        const status = await prisma.taskStatus.updateMany({
          where: { id: statusId, userId: req.auth!.userId },
          data: {
            ...(input.name !== undefined ? { name: input.name } : {}),
            ...(input.color !== undefined ? { color: input.color } : {}),
          },
        });
        if (!status.count)
          return res.status(404).json({ error: 'Status not found.' });
        const updated = await prisma.taskStatus.findFirst({
          where: { id: statusId, userId: req.auth!.userId },
          include: { _count: { select: { tasks: true } } },
        });
        res.status(200).json(toStatusResponse(updated));
      } catch (error) {
        if (isUniqueError(error))
          res
            .status(409)
            .json({
              code: 'status-name-taken',
              error: 'Status name already exists.',
            });
        else next(error);
      }
    }
  );

  router.put(
    '/:statusId/archive',
    auth,
    validateRequest(statusIdParam, 'params', 'Invalid status ID'),
    async (req, res, next) => {
      try {
        const { statusId } = statusIdParam.parse(req.params);
        const isArchived = req.body?.isArchived === true;
        const status = await prisma.taskStatus.updateMany({
          where: { id: statusId, userId: req.auth!.userId },
          data: { archivedAt: isArchived ? new Date() : null },
        });
        if (!status.count)
          return res.status(404).json({ error: 'Status not found.' });
        const updated = await prisma.taskStatus.findFirst({
          where: { id: statusId, userId: req.auth!.userId },
          include: { _count: { select: { tasks: true } } },
        });
        res.status(200).json(toStatusResponse(updated));
      } catch (error) {
        next(error);
      }
    }
  );

  router.delete(
    '/:statusId',
    auth,
    validateRequest(statusIdParam, 'params', 'Invalid status ID'),
    async (req, res, next) => {
      try {
        const { statusId } = statusIdParam.parse(req.params);
        const status = await prisma.taskStatus.deleteMany({
          where: { id: statusId, userId: req.auth!.userId },
        });
        if (!status.count)
          return res.status(404).json({ error: 'Status not found.' });
        res.status(204).end();
      } catch (error) {
        next(error);
      }
    }
  );

  return router;
}

function isUniqueError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 'P2002'
  );
}

function toStatusResponse(
  status: {
    id: number;
    name: string;
    color: string | null;
    sortOrder: number;
    archivedAt: Date | null;
    _count: { tasks: number };
  } | null
) {
  if (!status) return null;
  return {
    id: status.id,
    name: status.name,
    color: status.color,
    sortOrder: status.sortOrder,
    taskCount: status._count.tasks,
    isArchived: status.archivedAt !== null,
    archivedAt: status.archivedAt,
  };
}
