import { describe, expect, it, vi } from 'vitest';
import type { TimelineTaskRecord } from './models/timeline-task.model';
import { TaskTimelineService } from './task-timeline.service';
import { timelineQueryValidator } from './validators/timeline-query.validator';

const query = timelineQueryValidator.parse({
  from: '2026-11-16',
  to: '2026-11-22',
});

function timelineTask(
  overrides: Partial<TimelineTaskRecord> = {}
): TimelineTaskRecord {
  return {
    id: 1,
    title: 'Planning',
    createdAt: new Date('2026-11-01T10:00:00.000Z'),
    updatedAt: new Date('2026-11-02T11:00:00.000Z'),
    projectId: 7,
    scheduledDate: new Date('2026-11-15T00:00:00.000Z'),
    dueDate: new Date('2026-11-24T00:00:00.000Z'),
    isDone: false,
    project: { name: 'Roadmap', color: '#2563EB' },
    priorityLevel: { name: 'High' },
    ...overrides,
  };
}

describe('TaskTimelineService', () => {
  it('groups overlapping bars by project and counts undated tasks', async () => {
    const listTimelineTasks = vi.fn().mockResolvedValue({
      tasks: [
        timelineTask(),
        timelineTask({
          id: 2,
          title: 'Same day',
          scheduledDate: null,
          dueDate: new Date('2026-11-18T00:00:00.000Z'),
        }),
        timelineTask({
          id: 3,
          scheduledDate: new Date('2026-11-01T00:00:00.000Z'),
          dueDate: new Date('2026-11-10T00:00:00.000Z'),
        }),
        timelineTask({
          id: 4,
          scheduledDate: null,
          dueDate: null,
        }),
      ],
      timeZone: 'UTC',
      today: '2026-11-19',
    });
    const service = new TaskTimelineService({ listTimelineTasks });

    const result = await service.list('owner-1', query);

    expect(listTimelineTasks).toHaveBeenCalledWith('owner-1', query);
    expect(result.undatedCount).toBe(1);
    expect(result.projects).toHaveLength(1);
    expect(result.projects[0]).toMatchObject({
      projectId: 7,
      projectName: 'Roadmap',
      projectColor: '#2563EB',
    });
    expect(result.projects[0]!.bars).toEqual([
      expect.objectContaining({
        id: 1,
        createdAt: '2026-11-01T10:00:00.000Z',
        updatedAt: '2026-11-02T11:00:00.000Z',
        start: '2026-11-15',
        end: '2026-11-24',
        isOverdue: false,
        priority: 'high',
      }),
      expect.objectContaining({
        id: 2,
        start: '2026-11-18',
        end: '2026-11-18',
      }),
    ]);
  });

  it('includes completed bars when returned by the query and marks them not overdue', async () => {
    const listTimelineTasks = vi.fn().mockResolvedValue({
      tasks: [
        timelineTask({
          isDone: true,
          scheduledDate: new Date('2026-11-18T00:00:00.000Z'),
        }),
      ],
      timeZone: 'UTC',
      today: '2026-11-19',
    });
    const service = new TaskTimelineService({ listTimelineTasks });

    const result = await service.list('owner-1', {
      ...query,
      includeCompleted: true,
    });

    expect(result.projects[0]!.bars[0]).toMatchObject({
      isDone: true,
      isOverdue: false,
    });
  });

  it('lists a weekly repeat on its chosen weekdays, even when its next date is earlier', async () => {
    const listTimelineTasks = vi.fn().mockResolvedValue({
      tasks: [
        timelineTask({
          scheduledDate: null,
          // A Friday before the window; repeats Mon, Wed, Fri.
          dueDate: new Date('2026-11-13T00:00:00.000Z'),
          recurrence: 'weekly',
          recurrenceDays: [1, 3, 5],
        }),
      ],
      timeZone: 'UTC',
      today: '2026-11-19',
    });
    const service = new TaskTimelineService({ listTimelineTasks });

    const result = await service.list('owner-1', query);

    expect(result.projects[0]!.bars[0]).toMatchObject({
      recurrence: 'weekly',
      recurrenceDays: [1, 3, 5],
      nextOccurrence: '2026-11-13',
      isOverdue: true,
      occurrences: ['2026-11-16', '2026-11-18', '2026-11-20'],
    });
  });

  it('marks one-off bars as not repeating', async () => {
    const listTimelineTasks = vi.fn().mockResolvedValue({
      tasks: [timelineTask()],
      timeZone: 'UTC',
      today: '2026-11-19',
    });
    const service = new TaskTimelineService({ listTimelineTasks });

    const result = await service.list('owner-1', query);

    expect(result.projects[0]!.bars[0]).toMatchObject({
      recurrence: 'none',
      nextOccurrence: null,
      occurrences: [],
    });
  });
});
