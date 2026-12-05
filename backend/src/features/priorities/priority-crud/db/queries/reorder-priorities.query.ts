import type { Prisma } from '@prisma/client';
import { prisma } from '../../../../../shared/db/prisma.client';
import { InvalidPriorityOrderError } from '../../errors/invalid-priority-order.error';

export async function reorderPriorities(userId: string, priorityIds: number[]) {
  return prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    const priorities = await tx.priorityLevel.findMany({
      where: { userId },
      select: { id: true, sortOrder: true, deletedAt: true },
    });
    const reorderableIds = priorities
      .filter(({ deletedAt }) => deletedAt === null)
      .map(({ id }) => id);
    const uniqueIds = [...new Set(priorityIds)];
    if (
      uniqueIds.length !== priorityIds.length ||
      uniqueIds.length !== reorderableIds.length ||
      uniqueIds.some((id) => !reorderableIds.includes(id))
    ) {
      throw new InvalidPriorityOrderError();
    }

    const deletedIds = priorities
      .filter(({ deletedAt }) => deletedAt !== null)
      .sort(
        (left, right) => left.sortOrder - right.sortOrder || left.id - right.id
      )
      .map(({ id }) => id);
    const orderedIds = [...uniqueIds, ...deletedIds];
    const occupiedSortOrders = new Set(
      priorities.map(({ sortOrder }) => sortOrder)
    );
    let temporarySortOrder = -1;

    // The unique index also covers deleted rows, so stage every row before assigning final slots.
    for (const { id } of priorities) {
      while (occupiedSortOrders.has(temporarySortOrder)) {
        temporarySortOrder -= 1;
      }
      await tx.priorityLevel.update({
        where: { id, userId },
        data: { sortOrder: temporarySortOrder },
      });
      occupiedSortOrders.add(temporarySortOrder);
      temporarySortOrder -= 1;
    }

    const reordered = [];
    for (const [index, id] of orderedIds.entries()) {
      const priority = await tx.priorityLevel.update({
        where: { id, userId },
        data: { sortOrder: index + 1 },
        include: {
          _count: {
            select: { tasks: true },
          },
        },
      });
      if (index < uniqueIds.length) reordered.push(priority);
    }
    return reordered;
  });
}
