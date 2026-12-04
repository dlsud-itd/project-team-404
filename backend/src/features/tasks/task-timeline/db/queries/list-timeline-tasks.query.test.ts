import { describe, expect, it } from 'vitest';
import { buildTimelineTasksWhere } from './list-timeline-tasks.query';
import { timelineQueryValidator } from '../../validators/timeline-query.validator';

describe('buildTimelineTasksWhere', () => {
  it('includes only the selected configured status IDs', () => {
    const query = timelineQueryValidator.parse({
      from: '2026-11-01',
      to: '2026-11-30',
      statusIds: '7,9',
    });

    const where = buildTimelineTasksWhere(query, 'user-123', '2026-11-15');

    expect(where.AND).toContainEqual({ statusId: { in: [7, 9] } });
  });

  it('includes repeating tasks whose scheduled occurrence is overdue', () => {
    const query = timelineQueryValidator.parse({
      from: '2026-11-01',
      to: '2026-11-30',
      overdue: 'true',
    });

    const where = buildTimelineTasksWhere(query, 'user-123', '2026-11-15');

    expect(where.AND).toContainEqual({
      isDone: false,
      OR: [
        { dueDate: { lt: new Date('2026-11-15T00:00:00.000Z') } },
        {
          dueDate: null,
          recurrence: { in: ['daily', 'weekly', 'monthly'] },
          scheduledDate: { lt: new Date('2026-11-15T00:00:00.000Z') },
        },
      ],
    });
  });
});
