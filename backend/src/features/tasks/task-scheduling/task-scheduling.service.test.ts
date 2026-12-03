import { describe, expect, it, vi } from 'vitest';
import type { TaskRecord } from '../shared/models/task.model';
import {
  TaskCannotBePostponedError,
  TaskSchedulingService,
} from './task-scheduling.service';

const task = { id: 7, archivedAt: null } as unknown as TaskRecord;

function service(
  preview: Awaited<
    ReturnType<
      ConstructorParameters<
        typeof TaskSchedulingService
      >[0]['previewPostponeDate']
    >
  >
) {
  return new TaskSchedulingService({
    updateTaskSchedule: vi.fn(),
    rescheduleTask: vi.fn(),
    previewPostponeDate: vi.fn().mockResolvedValue(preview),
  });
}

describe('TaskSchedulingService.postponeDate', () => {
  it('returns the day Postpone would move the task to', async () => {
    await expect(
      service({ date: '2026-12-07' }).postponeDate(task, 'user-1')
    ).resolves.toEqual({ date: '2026-12-07' });
  });

  it('says why a task cannot be postponed', async () => {
    await expect(
      service({ error: 'series-ended' }).postponeDate(task, 'user-1')
    ).rejects.toBeInstanceOf(TaskCannotBePostponedError);
  });
});
