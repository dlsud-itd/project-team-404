import type { Prisma } from '@prisma/client';
import { prisma } from '../../../../shared/db/prisma.client';
import { buildArchiveCursorConditions } from '../../utils/archive-cursor';
import type {
  ArchiveCursor,
  ArchivePage,
  ArchivedStatus,
} from '../../types/archive.types';

export async function listArchivedStatuses(
  userId: string,
  limit: number,
  cursor?: ArchiveCursor
): Promise<ArchivePage<ArchivedStatus>> {
  const where: Prisma.TaskStatusWhereInput = {
    userId,
    archivedAt: { not: null },
  };
  const pageWhere: Prisma.TaskStatusWhereInput = cursor
    ? {
        ...where,
        OR: buildArchiveCursorConditions('statuses', cursor),
      }
    : where;
  const [items, total] = await Promise.all([
    prisma.taskStatus.findMany({
      where: pageWhere,
      orderBy: [{ archivedAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      select: {
        id: true,
        name: true,
        color: true,
        category: true,
        archivedAt: true,
      },
    }),
    prisma.taskStatus.count({ where }),
  ]);
  return { items, total };
}
