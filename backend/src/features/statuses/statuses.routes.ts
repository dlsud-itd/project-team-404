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
const statusCategory = z.enum(['todo', 'in_progress', 'complete']);
const createStatusBody = statusBody.extend({ category: statusCategory });
const statusIdParam = z.coerce.number().int().positive();
const reorderStatusesBody = z
  .object({
    statusIds: z.array(z.number().int().positive()),
  })
  .strict()
  .refine(
    ({ statusIds }) => new Set(statusIds).size === statusIds.length,
    'Status IDs must be unique.'
  );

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
          category: status.category,
          isDefault: status.isDefault,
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
    validateRequest(createStatusBody, 'body', 'Invalid status details'),
    async (req, res, next) => {
      try {
        const input = res.locals.validated as z.infer<typeof createStatusBody>;
        const status = await prisma.$transaction(async (transaction) => {
          const [last, defaultStatus] = await Promise.all([
            transaction.taskStatus.findFirst({
              where: { userId: req.auth!.userId },
              orderBy: [{ sortOrder: 'desc' }, { id: 'desc' }],
              select: { sortOrder: true },
            }),
            transaction.taskStatus.findFirst({
              where: {
                userId: req.auth!.userId,
                category: input.category,
                isDefault: true,
                archivedAt: null,
              },
              select: { id: true },
            }),
          ]);
          return transaction.taskStatus.create({
            data: {
              userId: req.auth!.userId,
              name: input.name,
              color: input.color ?? null,
              category: input.category,
              isDefault: defaultStatus === null,
              sortOrder: (last?.sortOrder ?? -1) + 1,
            },
          });
        });
        res.status(201).json({
          ...status,
          taskCount: 0,
          isArchived: false,
          archivedAt: null,
        });
      } catch (error) {
        if (isUniqueError(error))
          res.status(409).json({
            code: 'status-name-taken',
            error: 'Status name already exists.',
          });
        else next(error);
      }
    }
  );

  router.put(
    '/reorder',
    auth,
    validateRequest(reorderStatusesBody, 'body', 'Invalid status order'),
    async (req, res, next) => {
      try {
        const { statusIds } = res.locals.validated as z.infer<
          typeof reorderStatusesBody
        >;
        const result = await prisma.$transaction(async (transaction) => {
          const activeStatuses = await transaction.taskStatus.findMany({
            where: { userId: req.auth!.userId, archivedAt: null },
            select: { id: true },
          });
          const currentIds = activeStatuses
            .map(({ id }) => id)
            .sort((a, b) => a - b);
          const requestedIds = [...statusIds].sort((a, b) => a - b);
          if (
            currentIds.length !== requestedIds.length ||
            currentIds.some((id, index) => id !== requestedIds[index])
          ) {
            return false;
          }
          await Promise.all(
            statusIds.map((id, sortOrder) =>
              transaction.taskStatus.updateMany({
                where: { id, userId: req.auth!.userId, archivedAt: null },
                data: { sortOrder },
              })
            )
          );
          return true;
        });
        if (!result)
          return res.status(409).json({
            code: 'status-order-changed',
            error: 'The available statuses changed. Reload and try again.',
          });
        res.status(204).end();
      } catch (error) {
        next(error);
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
        const statusId = Number(req.params.statusId);
        const input = res.locals.validated as Partial<
          z.infer<typeof statusBody>
        >;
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
          res.status(409).json({
            code: 'status-name-taken',
            error: 'Status name already exists.',
          });
        else next(error);
      }
    }
  );

  router.put(
    '/:statusId/default',
    auth,
    validateRequest(statusIdParam, 'params', 'Invalid status ID'),
    async (req, res, next) => {
      try {
        const statusId = res.locals.validated as number;
        const status = await prisma.$transaction(async (transaction) => {
          const target = await transaction.taskStatus.findFirst({
            where: { id: statusId, userId: req.auth!.userId, archivedAt: null },
            select: { id: true, category: true },
          });
          if (!target) return null;
          await transaction.taskStatus.updateMany({
            where: {
              userId: req.auth!.userId,
              category: target.category,
              isDefault: true,
            },
            data: { isDefault: false },
          });
          await transaction.taskStatus.update({
            where: { id: target.id },
            data: { isDefault: true },
          });
          return transaction.taskStatus.findFirst({
            where: { id: target.id, userId: req.auth!.userId },
            include: { _count: { select: { tasks: true } } },
          });
        });
        if (!status)
          return res.status(404).json({ error: 'Status not found.' });
        res.status(200).json(toStatusResponse(status));
      } catch (error) {
        next(error);
      }
    }
  );

  router.put(
    '/:statusId/archive',
    auth,
    validateRequest(statusIdParam, 'params', 'Invalid status ID'),
    async (req, res, next) => {
      try {
        const statusId = res.locals.validated as number;
        const isArchived = req.body?.isArchived === true;
        const status = await prisma.$transaction(async (transaction) => {
          const current = await transaction.taskStatus.findFirst({
            where: { id: statusId, userId: req.auth!.userId },
          });
          if (!current) return { kind: 'missing' as const };
          if (isArchived && current.isDefault)
            return { kind: 'default' as const };
          if (isArchived) {
            const fallback = await transaction.taskStatus.findFirst({
              where: {
                userId: req.auth!.userId,
                category: current.category,
                isDefault: true,
                archivedAt: null,
              },
              select: { id: true },
            });
            if (!fallback) return { kind: 'no-default' as const };
            await transaction.task.updateMany({
              where: { userId: req.auth!.userId, statusId: current.id },
              data: { statusId: fallback.id },
            });
          }
          const updated = await transaction.taskStatus.update({
            where: { id: current.id },
            data: { archivedAt: isArchived ? new Date() : null },
            include: { _count: { select: { tasks: true } } },
          });
          return { kind: 'ok' as const, status: updated };
        });
        if (status.kind === 'missing')
          return res.status(404).json({ error: 'Status not found.' });
        if (status.kind === 'default')
          return res.status(409).json({
            code: 'default-status-protected',
            error: 'The default status for a category cannot be archived.',
          });
        if (status.kind === 'no-default')
          return res.status(409).json({
            code: 'status-category-default-missing',
            error:
              'Set a default status for this category before archiving this status.',
          });
        res.status(200).json(toStatusResponse(status.status));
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
        const statusId = res.locals.validated as number;
        const result = await prisma.$transaction(async (transaction) => {
          const status = await transaction.taskStatus.findFirst({
            where: { id: statusId, userId: req.auth!.userId },
            select: {
              id: true,
              category: true,
              isDefault: true,
              archivedAt: true,
            },
          });
          if (!status) return 'missing' as const;
          if (status.isDefault) return 'default' as const;
          if (status.archivedAt === null) return 'not-archived' as const;
          const fallback = await transaction.taskStatus.findFirst({
            where: {
              userId: req.auth!.userId,
              category: status.category,
              isDefault: true,
              archivedAt: null,
            },
            select: { id: true },
          });
          if (!fallback) return 'no-default' as const;
          await transaction.task.updateMany({
            where: { userId: req.auth!.userId, statusId: status.id },
            data: { statusId: fallback.id },
          });
          await transaction.taskStatus.delete({ where: { id: status.id } });
          return 'deleted' as const;
        });
        if (result === 'missing')
          return res.status(404).json({ error: 'Status not found.' });
        if (result === 'default')
          return res.status(409).json({
            code: 'default-status-protected',
            error: 'The default status for a category cannot be deleted.',
          });
        if (result === 'not-archived')
          return res.status(409).json({
            code: 'status-not-archived',
            error: 'Only archived statuses can be permanently deleted.',
          });
        if (result === 'no-default')
          return res.status(409).json({
            code: 'status-category-default-missing',
            error:
              'Set a default status for this category before deleting this status.',
          });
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
    category: 'todo' | 'in_progress' | 'complete';
    isDefault: boolean;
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
    category: status.category,
    isDefault: status.isDefault,
    sortOrder: status.sortOrder,
    taskCount: status._count.tasks,
    isArchived: status.archivedAt !== null,
    archivedAt: status.archivedAt,
  };
}
