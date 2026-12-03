import { taskDueDate } from './task-due-date.util';

describe('taskDueDate', () => {
  it('is the end date of a one-off task', () => {
    expect(
      taskDueDate({ dueDate: '2026-12-12', scheduledDate: '2026-12-01', isRecurring: false }),
    ).toBe('2026-12-12');
  });

  it('is nothing for a one-off task without an end date', () => {
    expect(taskDueDate({ dueDate: null, scheduledDate: '2026-12-01', isRecurring: false })).toBe(
      null,
    );
  });

  it('is the occurrence day of a repeating task, which has no end date', () => {
    expect(taskDueDate({ dueDate: null, scheduledDate: '2026-12-12', isRecurring: true })).toBe(
      '2026-12-12',
    );
  });
});
