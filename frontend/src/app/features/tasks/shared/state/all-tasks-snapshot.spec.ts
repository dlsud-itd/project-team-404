import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SessionService } from '../../../auth/session/session.service';
import type { Task } from '../types/task.types';
import { AllTasksSnapshot } from './all-tasks-snapshot';

function task(taskId: number, changes: Partial<Task> = {}): Task {
  return {
    taskId,
    projectId: 1,
    createdAt: `2026-12-0${taskId}T00:00:00.000Z`,
    prioritySortOrder: 2,
    completedAt: null,
    isArchived: false,
    ...changes,
  } as Task;
}

describe('AllTasksSnapshot', () => {
  const user = signal<{ id: string } | null>({ id: 'user-1' });
  let snapshot: AllTasksSnapshot;

  beforeEach(() => {
    user.set({ id: 'user-1' });
    TestBed.configureTestingModule({
      providers: [{ provide: SessionService, useValue: { currentUser: () => user() } }],
    });
    snapshot = TestBed.inject(AllTasksSnapshot);
  });

  it('has nothing until the tasks are downloaded', () => {
    expect(snapshot.activeTasks()).toBeUndefined();
  });

  it("gives a project's open tasks in the server's default order", () => {
    snapshot.set([
      task(1, { prioritySortOrder: 3 }),
      task(2),
      task(3, { completedAt: '2026-12-03T10:00:00.000Z' }),
      task(4, { isArchived: true }),
      task(5, { projectId: 2 }),
      task(6, { prioritySortOrder: 1 }),
    ]);

    expect(snapshot.activeTasks(1)!.map((t) => t.taskId)).toEqual([6, 2, 1]);
    expect(snapshot.activeTasks()!.map((t) => t.taskId)).toEqual([6, 2, 5, 1]);
  });

  it("never gives one user's tasks to another", () => {
    snapshot.set([task(1)]);
    user.set({ id: 'user-2' });

    expect(snapshot.activeTasks()).toBeUndefined();
  });
});
