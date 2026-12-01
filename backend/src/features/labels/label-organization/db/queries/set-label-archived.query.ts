import { prisma } from '../../../../../shared/db/prisma.client';

const labelCount = {
  _count: {
    select: {
      taskLabels: {
        where: { task: { deletedAt: null } },
      },
    },
  },
} as const;

export async function setLabelArchived(
  labelId: number,
  userId: string,
  isArchived: boolean
) {
  return prisma.$transaction(async (transaction) => {
    const updated = await transaction.label.updateMany({
      where: {
        id: labelId,
        userId,
        archivedAt: isArchived ? null : { not: null },
      },
      data: { archivedAt: isArchived ? new Date() : null },
    });

    const existing = await transaction.label.findFirst({
      where: { id: labelId, userId },
    });
    if (
      !existing ||
      (updated.count === 0 && (existing.archivedAt !== null) !== isArchived)
    ) {
      return null;
    }

    if (isArchived) {
      // Archiving a label removes it from all assigned tasks.
      await transaction.taskLabel.deleteMany({
        where: {
          labelId,
          task: { userId },
        },
      });
    }

    return transaction.label.findFirst({
      where: { id: labelId, userId },
      include: labelCount,
    });
  });
}
