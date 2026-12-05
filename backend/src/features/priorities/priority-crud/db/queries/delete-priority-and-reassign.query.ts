import { prisma } from '../../../../../shared/db/prisma.client';
import { DefaultPriorityArchiveError } from '../../errors/default-priority-archive.error';
import { ReassignRequiredError } from '../../errors/reassign-required.error';
import { LastPriorityError } from '../../errors/last-priority.error';

export async function deletePriorityAndReassign(
  priorityId: number,
  userId: string,
  query: { reassignTo?: number }
) {
  return prisma.$transaction(async (transaction) => {
    const current = await transaction.priorityLevel.findFirst({
      where: { id: priorityId, userId, deletedAt: null },
      include: {
        _count: {
          select: { tasks: true },
        },
      },
    });
    if (!current) return null;

    if (current.isDefault) {
      throw new DefaultPriorityArchiveError(
        'Choose another default priority before deleting this one'
      );
    }

    // Tasks can only move to a level that is still in use.
    const active = await transaction.priorityLevel.findMany({
      where: {
        userId,
        deletedAt: null,
        archivedAt: null,
        id: { not: priorityId },
      },
    });
    if (active.length === 0) {
      throw new LastPriorityError();
    }

    const reassignTarget = query.reassignTo
      ? active.find(
          (item: { id: number }) =>
            item.id === query.reassignTo && item.id !== priorityId
        )
      : (active.find((item: { isDefault: boolean }) => item.isDefault) ??
        active[0]);
    if (query.reassignTo && !reassignTarget) {
      throw new ReassignRequiredError();
    }

    if (current._count.tasks > 0) {
      if (!reassignTarget) {
        throw new ReassignRequiredError();
      }
      await transaction.task.updateMany({
        where: { userId, priorityId, deletedAt: null },
        data: { priorityId: reassignTarget.id },
      });
    }

    return transaction.priorityLevel.update({
      where: { id: priorityId },
      data: { deletedAt: new Date(), isDefault: false },
      include: {
        _count: {
          select: { tasks: true },
        },
      },
    });
  });
}
