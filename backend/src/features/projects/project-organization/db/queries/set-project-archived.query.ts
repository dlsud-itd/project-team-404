import { prisma } from '../../../../../shared/db/prisma.client';

export async function setProjectArchived(
  projectId: number,
  userId: string,
  isArchived: boolean
) {
  return prisma.$transaction(async (transaction) => {
    const existing = await transaction.project.findFirst({
      where: { id: projectId, userId, deletedAt: null },
    });
    if (!existing) return null;
    if (isArchived && existing.isInbox) return null;

    const updatedAt = new Date();
    const archiveStamp = isArchived ? (existing.archivedAt ?? updatedAt) : null;

    if (existing.isArchived !== isArchived) {
      await transaction.project.updateMany({
        where: {
          id: projectId,
          userId,
          deletedAt: null,
          isArchived: !isArchived,
          ...(isArchived ? { isInbox: false } : {}),
        },
        data: {
          isArchived,
          archivedAt: archiveStamp,
          updatedAt,
        },
      });
    }

    if (isArchived) {
      // Archiving a project also archives all of its active (non-archived, non-deleted) tasks.
      await transaction.task.updateMany({
        where: {
          projectId,
          userId,
          deletedAt: null,
          archivedAt: null,
        },
        data: {
          archivedAt: archiveStamp,
          updatedAt,
        },
      });
    } else if (existing.isArchived && existing.archivedAt !== null) {
      // Restoring a project restores tasks that were archived alongside it (same timestamp).
      await transaction.task.updateMany({
        where: {
          projectId,
          userId,
          deletedAt: null,
          archivedAt: existing.archivedAt,
        },
        data: {
          archivedAt: null,
          updatedAt,
        },
      });
    }

    const project = await transaction.project.findFirst({
      where: { id: projectId, userId, deletedAt: null },
    });
    if (!project || project.isArchived !== isArchived) {
      return null;
    }
    return project;
  });
}
