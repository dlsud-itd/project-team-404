import { describe, expect, it } from 'vitest';
import type { TaskRecord } from './task.model';
import { toTaskModel } from './task.model';

const record: TaskRecord = {
  id: 21,
  userId: 'owner-1',
  projectId: 4,
  position: 1,
  title: 'Review sprint plan',
  description: 'Check the milestones',
  priorityId: 3,
  dueDate: new Date('2026-11-02T00:00:00.000Z'),
  scheduledDate: null,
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
    id: 3,
    userId: 'owner-1',
    name: 'high',
    color: '#ef4444',
    isDefault: false,
    archivedAt: null,
    sortOrder: 3,
    deletedAt: null,
    createdAt: new Date('2026-10-30T00:00:00.000Z'),
    updatedAt: new Date('2026-10-30T00:00:00.000Z'),
  },
  taskLabels: [],
};

describe('toTaskModel', () => {
  it('removes private fields and normalizes dates', () => {
    const model = toTaskModel(record);

    expect(model).not.toHaveProperty('userId');
    expect(model).not.toHaveProperty('deletedAt');
    expect(model.dueDate).toBe('2026-11-02');
    expect(model.position).toBe(1);
    expect(model.isArchived).toBe(false);
    expect(model.archivedAt).toBeNull();
    expect(model.priority).toEqual({
      id: 3,
      name: 'high',
      color: '#ef4444',
      sortOrder: 3,
    });
    expect(model.labels).toEqual([]);
    expect(model.createdAt).toEqual(record.createdAt);
  });

  it.each(['Low', 'Medium', 'High'])(
    'preserves the ID for the %s priority',
    (name) => {
      const priority = { ...record.priorityLevel, id: 42, name };
      const model = toTaskModel({
        ...record,
        priorityId: 42,
        priorityLevel: priority,
      });
      expect(model.priority).toEqual({
        id: 42,
        name,
        color: priority.color,
        sortOrder: 3,
      });
    }
  );

  it('marks archived tasks and their archived labels in the public model', () => {
    const archivedAt = new Date('2026-11-10T09:30:00.000Z');
    const model = toTaskModel({
      ...record,
      archivedAt,
      taskLabels: [
        {
          taskId: 21,
          labelId: 8,
          label: {
            id: 8,
            userId: 'owner-1',
            name: 'Archived',
            color: '#123456',
            sortOrder: 1,
            archivedAt,
            createdAt: record.createdAt,
            updatedAt: record.updatedAt,
          },
        },
      ],
    });

    expect(model).toMatchObject({ isArchived: true, archivedAt });
    expect(model.labels).toEqual([
      {
        id: 8,
        name: 'Archived',
        color: '#123456',
        isArchived: true,
        archivedAt,
      },
    ]);
  });

  it('returns custom priority details for user-managed levels', () => {
    const model = toTaskModel({
      ...record,
      priorityLevel: {
        ...record.priorityLevel,
        id: 21,
        name: 'Test',
        color: '#123456',
        sortOrder: 4,
      },
    });

    expect(model.priority).toEqual({
      id: 21,
      name: 'Test',
      color: '#123456',
      sortOrder: 4,
    });
  });
});
