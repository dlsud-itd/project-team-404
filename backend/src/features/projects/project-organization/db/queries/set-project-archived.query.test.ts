import { beforeEach, describe, expect, it, vi } from 'vitest';

const tx = {
  project: {
    updateMany: vi.fn(),
    findFirst: vi.fn(),
  },
  task: {
    updateMany: vi.fn(),
  },
};

vi.mock('../../../../../shared/db/prisma.client', () => ({
  prisma: {
    $transaction: vi.fn(async (callback: (client: typeof tx) => unknown) =>
      callback(tx)
    ),
  },
}));

import { setProjectArchived } from './set-project-archived.query';

const baseProject = {
  id: 7,
  userId: 'user-123',
  name: 'Planning',
  description: null,
  color: null,
  isInbox: false,
  isFavorite: false,
  isArchived: false,
  archivedAt: null as Date | null,
  sortOrder: 0,
  lastAccessedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  deletedAt: null,
};

describe('setProjectArchived query', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('sets the archive timestamp and archives all active tasks in the project', async () => {
    const archivedAt = new Date('2026-11-10T09:30:00.000Z');
    tx.project.findFirst
      .mockResolvedValueOnce(baseProject)
      .mockResolvedValueOnce({ ...baseProject, isArchived: true, archivedAt });
    tx.project.updateMany.mockResolvedValue({ count: 1 });
    tx.task.updateMany.mockResolvedValue({ count: 2 });

    const result = await setProjectArchived(7, 'user-123', true);

    const projectQuery = tx.project.updateMany.mock.calls[0]?.[0];
    expect(projectQuery).toMatchObject({
      where: {
        id: 7,
        userId: 'user-123',
        deletedAt: null,
        isInbox: false,
        isArchived: false,
      },
      data: {
        isArchived: true,
        archivedAt: expect.any(Date),
        updatedAt: expect.any(Date),
      },
    });
    expect(tx.task.updateMany).toHaveBeenCalledWith({
      where: {
        projectId: 7,
        userId: 'user-123',
        deletedAt: null,
        archivedAt: null,
      },
      data: {
        archivedAt: projectQuery.data.archivedAt,
        updatedAt: expect.any(Date),
      },
    });
    expect(result?.archivedAt).toEqual(archivedAt);
  });

  it('clears the archive timestamp and restores tasks archived with the project', async () => {
    const previousArchivedAt = new Date('2026-11-10T09:30:00.000Z');
    tx.project.findFirst
      .mockResolvedValueOnce({
        ...baseProject,
        isArchived: true,
        archivedAt: previousArchivedAt,
      })
      .mockResolvedValueOnce({
        ...baseProject,
        isArchived: false,
        archivedAt: null,
      });
    tx.project.updateMany.mockResolvedValue({ count: 1 });
    tx.task.updateMany.mockResolvedValue({ count: 2 });

    await setProjectArchived(7, 'user-123', false);

    expect(tx.project.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 7,
          userId: 'user-123',
          deletedAt: null,
          isArchived: true,
        },
        data: expect.objectContaining({
          isArchived: false,
          archivedAt: null,
        }),
      })
    );
    expect(tx.task.updateMany).toHaveBeenCalledWith({
      where: {
        projectId: 7,
        userId: 'user-123',
        deletedAt: null,
        archivedAt: previousArchivedAt,
      },
      data: {
        archivedAt: null,
        updatedAt: expect.any(Date),
      },
    });
  });
});
