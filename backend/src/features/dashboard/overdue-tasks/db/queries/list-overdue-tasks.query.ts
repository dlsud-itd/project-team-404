import { prisma } from '../../../../../shared/db/prisma.client';

export async function listOverdueTasks(userId: string, before: Date) {
  return prisma.task.findMany({
    where: {
      userId,
      isDone: false,
      deletedAt: null,
      archivedAt: null,
      AND: [
        {
          OR: [
            // A one-off task is overdue once its end date has passed.
            { dueDate: { not: null, lt: before } },
            // A repeating task has no end date: its occurrence day (start date) has passed.
            {
              dueDate: null,
              recurrence: { in: ['daily', 'weekly', 'monthly'] },
              scheduledDate: { lt: before },
            },
          ],
        },
        {
          OR: [
            { projectId: null },
            {
              project: {
                is: { isArchived: false, deletedAt: null },
              },
            },
          ],
        },
      ],
    },
    orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }, { id: 'asc' }],
    include: {
      priorityLevel: true,
      taskLabels: { include: { label: true } },
    },
  });
}
