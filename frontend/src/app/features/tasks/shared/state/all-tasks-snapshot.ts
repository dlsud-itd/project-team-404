import { Injectable, inject } from '@angular/core';
import { SessionService } from '../../../auth/session/session.service';
import type { Task } from '../types/task.types';

/**
 * The last full list of the user's tasks the app downloaded (the sidebar calendar loads every
 * task when the app opens). A task list opened for the first time draws from it at once while
 * its own request is on the way, instead of showing a loader; the server's answer then replaces
 * it. It belongs to the signed-in user: anyone else gets nothing.
 */
@Injectable({ providedIn: 'root' })
export class AllTasksSnapshot {
  private readonly session = inject(SessionService);
  private tasks: readonly Task[] | null = null;
  private owner: string | null = null;

  set(tasks: readonly Task[]): void {
    this.tasks = tasks;
    this.owner = this.user();
  }

  /**
   * The open (not done, not archived) tasks, of one project or of all, in the server's default
   * order: priority, then oldest first. Undefined when there is no snapshot for this user.
   */
  activeTasks(projectId?: number): Task[] | undefined {
    if (!this.tasks || this.owner !== this.user()) return undefined;
    return this.tasks
      .filter(
        (task) =>
          task.completedAt === null &&
          !task.isArchived &&
          (projectId === undefined || task.projectId === projectId),
      )
      .sort(
        (left, right) =>
          (left.prioritySortOrder ?? 0) - (right.prioritySortOrder ?? 0) ||
          (left.createdAt ?? '').localeCompare(right.createdAt ?? '') ||
          left.taskId - right.taskId,
      );
  }

  private user(): string | null {
    return this.session.currentUser()?.id ?? null;
  }
}
