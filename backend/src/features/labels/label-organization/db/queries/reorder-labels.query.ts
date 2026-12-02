import type { Prisma } from '@prisma/client';
import { prisma } from '../../../../../shared/db/prisma.client';
import { InvalidLabelOrderError } from '../../errors/invalid-label-order.error';

export async function reorderLabels(userId: string, labelIds: number[]) {
  return prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    const labels = await tx.label.findMany({
      where: { userId },
      select: { id: true, sortOrder: true, archivedAt: true },
    });
    const activeIds = labels
      .filter(({ archivedAt }) => archivedAt === null)
      .map(({ id }) => id);
    const uniqueIds = [...new Set(labelIds)];
    if (
      uniqueIds.length !== labelIds.length ||
      uniqueIds.length !== activeIds.length ||
      uniqueIds.some((id) => !activeIds.includes(id))
    ) {
      throw new InvalidLabelOrderError();
    }

    const archivedIds = labels
      .filter(({ archivedAt }) => archivedAt !== null)
      .sort(
        (left, right) => left.sortOrder - right.sortOrder || left.id - right.id
      )
      .map(({ id }) => id);

    for (const [sortOrder, id] of [...uniqueIds, ...archivedIds].entries()) {
      await tx.label.updateMany({
        where: { id, userId },
        data: { sortOrder },
      });
    }

    return uniqueIds;
  });
}
