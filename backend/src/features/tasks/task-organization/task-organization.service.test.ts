import { describe, expect, it, vi } from 'vitest';
import { LabelNotFoundError } from '../../labels/label-crud/errors/label-not-found.error';
import { LabelArchivedError } from '../../labels/shared/errors/label-archived.error';
import type { LabelRecord } from '../../labels/shared/models/label.model';
import { TaskArchivedError } from '../shared/errors/task-archived.error';
import type { TaskRecord } from '../shared/models/task.model';
import { TaskOrganizationService } from './task-organization.service';

const task: TaskRecord = {
  id: 4,
  userId: 'user-1',
  projectId: null,
  position: 1,
  title: 'Organize tasks',
  description: null,
  priorityId: 2,
  scheduledDate: null,
  dueDate: null,
  recurrence: 'none',
  recurrenceDays: [],
  recurrenceEndDate: null,
  isDone: false,
  doneAt: null,
  archivedAt: null,
  createdAt: new Date('2026-10-30T00:00:00.000Z'),
  updatedAt: new Date('2026-10-30T00:00:00.000Z'),
  deletedAt: null,
  priorityLevel: {
    id: 2,
    userId: 'user-1',
    name: 'medium',
    color: '#a3a3a3',
    isDefault: true,
    archivedAt: null,
    sortOrder: 2,
    deletedAt: null,
    createdAt: new Date('2026-10-30T00:00:00.000Z'),
    updatedAt: new Date('2026-10-30T00:00:00.000Z'),
  },
  taskLabels: [],
};
const label: LabelRecord = {
  id: 8,
  userId: 'user-1',
  name: 'Work',
  color: '#f59e0b',
  sortOrder: 1,
  archivedAt: null,
  createdAt: new Date('2026-10-30T00:00:00.000Z'),
  updatedAt: new Date('2026-10-30T00:00:00.000Z'),
};

function dependencies() {
  return {
    updateOwnedTask: vi.fn().mockResolvedValue(task),
    findOwnedLabels: vi.fn().mockResolvedValue([label]),
    attachTaskLabels: vi.fn().mockResolvedValue([label]),
    detachTaskLabel: vi.fn().mockResolvedValue({ count: 1 }),
    listTaskLabels: vi.fn().mockResolvedValue([label]),
    findOwnedLabel: vi.fn().mockResolvedValue(label),
    setTaskArchived: vi.fn().mockResolvedValue(task),
    updateTaskPositions: vi
      .fn()
      .mockResolvedValue([{ taskId: 7, position: 1 }]),
    updateManualTaskPositions: vi
      .fn()
      .mockResolvedValue([{ taskId: 7, position: 1 }]),
  };
}

describe('TaskOrganizationService', () => {
  it('updates the priority only for the owned task', async () => {
    const deps = dependencies();
    vi.mocked(deps.updateOwnedTask).mockResolvedValue({
      ...task,
      priorityId: 3,
      priorityLevel: {
        id: 3,
        userId: 'user-1',
        name: 'high',
        color: '#ef4444',
        isDefault: false,
        sortOrder: 3,
        deletedAt: null,
        createdAt: new Date('2026-10-30T00:00:00.000Z'),
        updatedAt: new Date('2026-10-30T00:00:00.000Z'),
      },
    });
    const service = new TaskOrganizationService(deps);

    const result = await service.setPriority(task, 'user-1', 'high');

    expect(deps.updateOwnedTask).toHaveBeenCalledWith(4, 'user-1', {
      priority: 'high',
    });
    expect(result.priority).toEqual({
      id: 3,
      name: 'high',
      color: '#ef4444',
      sortOrder: 3,
    });
  });

  it('deduplicates label IDs before attaching them', async () => {
    const deps = dependencies();
    const service = new TaskOrganizationService(deps);

    const result = await service.attachLabels(task, 'user-1', [8, 8]);

    expect(deps.findOwnedLabels).toHaveBeenCalledWith([8], 'user-1');
    expect(deps.attachTaskLabels).toHaveBeenCalledWith(4, [8], 'user-1');
    expect(result).toHaveLength(1);
  });

  it('rejects cross-user labels before changing task links', async () => {
    const deps = dependencies();
    vi.mocked(deps.findOwnedLabels).mockResolvedValue([]);
    const service = new TaskOrganizationService(deps);

    await expect(
      service.attachLabels(task, 'user-2', [8])
    ).rejects.toBeInstanceOf(LabelNotFoundError);
    expect(deps.attachTaskLabels).not.toHaveBeenCalled();
  });

  it('allows repeated detach operations while retaining task labels state', async () => {
    const deps = dependencies();
    const service = new TaskOrganizationService(deps);

    await service.detachLabel(task, 'user-1', 8);
    await service.detachLabel(task, 'user-1', 8);

    expect(deps.detachTaskLabel).toHaveBeenCalledTimes(2);
    expect(deps.detachTaskLabel).toHaveBeenCalledWith(4, 8, 'user-1');
  });

  it('rejects task mutations when the task has been archived', async () => {
    const deps = dependencies();
    const service = new TaskOrganizationService(deps);
    const archivedTask = {
      ...task,
      archivedAt: new Date('2026-11-10T09:30:00.000Z'),
    };

    await expect(
      service.setPriority(archivedTask, 'user-1', 'high')
    ).rejects.toBeInstanceOf(TaskArchivedError);
    await expect(
      service.attachLabels(archivedTask, 'user-1', [8])
    ).rejects.toBeInstanceOf(TaskArchivedError);
    expect(deps.updateOwnedTask).not.toHaveBeenCalled();
    expect(deps.attachTaskLabels).not.toHaveBeenCalled();
  });

  it('rejects attaching an archived label without changing assignments', async () => {
    const deps = dependencies();
    vi.mocked(deps.findOwnedLabels).mockResolvedValue([
      { ...label, archivedAt: new Date('2026-11-10T09:30:00.000Z') },
    ]);
    const service = new TaskOrganizationService(deps);

    await expect(
      service.attachLabels(task, 'user-1', [8])
    ).rejects.toBeInstanceOf(LabelArchivedError);
    expect(deps.attachTaskLabels).not.toHaveBeenCalled();
  });

  it('delegates task reordering with the project and user scope', async () => {
    const deps = dependencies();
    const service = new TaskOrganizationService(deps);

    await expect(service.reorder(3, [7], 'user-1')).resolves.toEqual([
      { taskId: 7, position: 1 },
    ]);
    expect(deps.updateTaskPositions).toHaveBeenCalledWith(3, [7], 'user-1');
  });

  it('delegates Inbox task reordering with a null project', async () => {
    const deps = dependencies();
    const service = new TaskOrganizationService(deps);

    await service.reorder(null, [7], 'user-1');

    expect(deps.updateTaskPositions).toHaveBeenCalledWith(null, [7], 'user-1');
  });

  it('delegates All Tasks reordering to the global manual order', async () => {
    const deps = dependencies();
    const service = new TaskOrganizationService(deps);

    await service.reorder(null, [7, 8], 'user-1', 'all');

    expect(deps.updateManualTaskPositions).toHaveBeenCalledWith(
      [7, 8],
      'user-1'
    );
    expect(deps.updateTaskPositions).not.toHaveBeenCalled();
  });
});
