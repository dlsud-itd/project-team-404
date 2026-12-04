import type { Prisma } from '@prisma/client';
import { prisma } from '../../../../../shared/db/prisma.client';
import { getDateWindow } from '../../../../dashboard/shared/utils/date-window.util';
import type { ListTasksFilters } from '../../types/task-crud.types';

const taskInclude = {
  priorityLevel: true,
  status: true,
  taskLabels: { include: { label: true } },
} as const;

export function buildListTasksWhere(
  userId: string,
  filters: ListTasksFilters,
  overdueDate?: string
): Prisma.TaskWhereInput {
  const and: Prisma.TaskWhereInput[] = [
    {
      OR: [
        { projectId: null },
        { project: { is: { isArchived: false, deletedAt: null } } },
      ],
    },
  ];
  const priorityNames =
    filters.priorities ??
    (filters.priority !== undefined ? [filters.priority] : undefined);
  const labelIds =
    filters.labelIds ??
    (filters.labelId !== undefined ? [filters.labelId] : undefined);
  const priorityIds = normalizePriorityIds(filters.priorityIds);

  if (filters.dueFrom !== undefined || filters.dueTo !== undefined) {
    const dueDate = {
      ...(filters.dueFrom !== undefined
        ? { gte: toDate(filters.dueFrom) }
        : {}),
      ...(filters.dueTo !== undefined ? { lte: toDate(filters.dueTo) } : {}),
    };

    and.push(
      filters.dueTo !== undefined
        ? {
            OR: [
              { dueDate },
              {
                recurrence: { not: 'none' },
                scheduledDate: { lte: toDate(filters.dueTo) },
              },
            ],
          }
        : { dueDate }
    );
  }
  if (filters.hasDueDate !== undefined) {
    and.push({
      dueDate: filters.hasDueDate ? { not: null } : null,
    });
  }
  if (filters.overdue) {
    if (overdueDate === undefined) {
      throw new Error(
        'An overdue date is required when filtering overdue tasks'
      );
    }
    and.push({
      isDone: false,
      OR: [
        { dueDate: { lt: toDate(overdueDate) } },
        {
          dueDate: null,
          recurrence: { in: ['daily', 'weekly', 'monthly'] },
          scheduledDate: { lt: toDate(overdueDate) },
        },
      ],
    });
  }
  if (filters.recurring !== undefined) {
    and.push(
      filters.recurring
        ? { recurrence: { not: 'none' } }
        : { OR: [{ recurrence: 'none' }, { recurrence: null }] }
    );
  }
  if (labelIds !== undefined) {
    if ((filters.labelMatch ?? 'any') === 'all') {
      and.push(
        ...labelIds.map((labelId) => ({
          taskLabels: {
            some: { labelId, label: { userId } },
          },
        }))
      );
    } else {
      and.push({
        taskLabels: {
          some: { labelId: { in: labelIds }, label: { userId } },
        },
      });
    }
  }

  return {
    userId,
    deletedAt: null,
    ...(filters.projectId !== undefined
      ? { projectId: filters.projectId }
      : filters.projectIds !== undefined
        ? { projectId: { in: filters.projectIds } }
        : {}),
    ...(filters.status === 'active' ? { isDone: false } : {}),
    ...(filters.status === 'completed' ? { isDone: true } : {}),
    archivedAt: filters.isArchived ? { not: null } : null,
    ...(filters.isDone !== undefined ? { isDone: filters.isDone } : {}),
    ...(filters.statusIds !== undefined
      ? { statusId: { in: filters.statusIds } }
      : {}),
    ...(priorityNames !== undefined
      ? {
          priorityLevel: {
            is: {
              name: { in: priorityNames, mode: 'insensitive' },
            },
          },
        }
      : {}),
    ...(priorityIds && priorityIds.length > 0
      ? { priorityId: { in: priorityIds } }
      : {}),
    AND: and,
  };
}

export function buildListTasksOrderBy(
  filters: Pick<ListTasksFilters, 'orderBy' | 'orderDirection'>
): Prisma.TaskOrderByWithRelationInput[] {
  const direction = filters.orderDirection;

  if (filters.orderBy === null || filters.orderBy === undefined) {
    return [
      { priorityLevel: { sortOrder: 'asc' } },
      { createdAt: 'asc' },
      { id: 'asc' },
    ];
  }
  if (filters.orderBy === 'priority') {
    return [{ priorityLevel: { sortOrder: direction } }, { id: 'asc' }];
  }
  if (filters.orderBy === 'position') {
    return [{ isDone: 'asc' }, { position: direction }, { id: 'asc' }];
  }
  if (filters.orderBy === 'dueDate' || filters.orderBy === 'scheduledDate') {
    return [
      { [filters.orderBy]: { sort: direction, nulls: 'last' } },
      { id: 'asc' },
    ];
  }
  return [{ [filters.orderBy]: direction }, { id: 'asc' }];
}

export async function listTasks(userId: string, filters: ListTasksFilters) {
  const overdueDate =
    filters.overdue === true ? await getUserToday(userId) : undefined;

  return prisma.task.findMany({
    where: buildListTasksWhere(userId, filters, overdueDate),
    orderBy: buildListTasksOrderBy(filters),
    skip: (filters.page - 1) * filters.pageSize,
    take: filters.pageSize,
    include: taskInclude,
  });
}

export async function getUserToday(userId: string) {
  const owner = await prisma.user.findUnique({
    where: { id: userId },
    select: { timezone: true },
  });
  return getDateWindow(owner?.timezone ?? 'UTC', 0).startDate;
}

function toDate(value: string) {
  return new Date(`${value}T00:00:00.000Z`);
}

function normalizePriorityIds(value: number[] | undefined) {
  if (!value || value.length === 0) return undefined;
  return [...new Set(value.filter((id) => Number.isInteger(id) && id > 0))];
}
