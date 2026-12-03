import { Injectable, inject } from '@angular/core';
import { SessionService } from '../../auth/session/session.service';
import type { Task } from '../../tasks/shared/types/task.types';

/** How many lists to keep: enough for every section and a few projects. */
const MAX_LISTS = 20;

/**
 * The task lists the Inbox, Tasks, Today and other sections last showed, by the filter that
 * loaded them. Coming back to a section shows its list at once while a fresh copy loads, instead
 * of a loader or the previous section's tasks. It lives as long as the app, so it also covers
 * leaving Home for the Dashboard or Projects and coming back.
 *
 * Lists belong to the signed-in user: a different user (or none) starts from an empty cache.
 */
@Injectable({ providedIn: 'root' })
export class TaskListCache {
  private readonly session = inject(SessionService);
  private readonly lists = new Map<string, readonly Task[]>();
  private owner: string | null = null;

  get(filter: object): readonly Task[] | undefined {
    return this.lists.get(this.key(filter));
  }

  set(filter: object, tasks: readonly Task[]): void {
    const key = this.key(filter);
    // Re-inserting keeps the most recently used lists at the end of the Map.
    this.lists.delete(key);
    this.lists.set(key, tasks);
    if (this.lists.size > MAX_LISTS) this.lists.delete(this.lists.keys().next().value!);
  }

  private key(filter: object): string {
    const user = this.session.currentUser()?.id ?? null;
    if (user !== this.owner) {
      this.lists.clear();
      this.owner = user;
    }
    return JSON.stringify(filter);
  }
}
