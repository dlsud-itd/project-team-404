import { prisma } from '../../../../../shared/db/prisma.client';

const taskInclude = {
  priorityLevel: true,
  status: true,
  taskLabels: { include: { label: true } },
} as const;

export async function setTaskArchived(
  taskId: number,
  userId: string,
  isArchived: boolean
) {
  return prisma.$transaction(async (transaction) => {
    const existing = await transaction.task.findFirst({
      where: { id: taskId, userId, deletedAt: null },
      include: {
        project: { select: { id: true, isArchived: true, deletedAt: true } },
      },
    });
    if (!existing) return null;

    let movedProjectId: number | null | undefined;
    if (
      !isArchived &&
      existing.project !== null &&
      (existing.project.isArchived || existing.project.deletedAt !== null)
    ) {
      // Restoring a task whose project is still archived or deleted moves it to the Inbox.
      const inbox = await transaction.project.findFirst({
        where: { userId, isInbox: true, deletedAt: null },
        select: { id: true },
      });
      movedProjectId = inbox?.id ?? null;
    }

    const updated = await transaction.task.updateMany({
      where: {
        id: taskId,
        userId,
        deletedAt: null,
        ...(movedProjectId === undefined
          ? { archivedAt: isArchived ? null : { not: null } }
          : {}),
      },
      data: {
        archivedAt: isArchived ? (existing.archivedAt ?? new Date()) : null,
        ...(movedProjectId !== undefined ? { projectId: movedProjectId } : {}),
      },
    });

    const task = await transaction.task.findFirst({
      where: { id: taskId, userId, deletedAt: null },
      include: taskInclude,
    });
    if (
      !task ||
      (updated.count === 0 && (task.archivedAt !== null) !== isArchived)
    ) {
      return null;
    }
    return task;
  });
}
