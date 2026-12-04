import { Injectable, inject } from '@angular/core';
import { TaskService } from '../../task-crud/services/task.service';
import type { UpdateTaskResponse } from '../types/task.types';

/**
 * How long a tick waits, in ms, before it is saved. Each click on the same task starts the wait
 * again, so the user can change their mind; test-setup.ts sets 0 to save at once.
 */
export const completionSave = { delayMs: 2000 };

/** What the caller does when the save goes out, comes back, or isn't needed after all. */
export interface CompletionHandlers {
  /** The save is about to be sent (for a busy state). */
  sending?: () => void;
  saved?: (response: UpdateTaskResponse) => void;
  /** The save failed: the caller puts the task back to how it was before the clicks. */
  failed?: (error: unknown) => void;
  /** The task is back where it started, so nothing is saved. */
  cancelled?: () => void;
  /** After saved or failed. */
  finished?: () => void;
}

interface Pending {
  /** Done or not on the server, before the first click. */
  original: boolean;
  timer: ReturnType<typeof setTimeout>;
}

/**
 * Saves ticks (task done or not done) once the user has settled. Clicking a task's box again
 * within the wait restarts it, and ticking it back to where it started saves nothing, so
 * check-uncheck-check sends one request, and check-uncheck sends none.
 */
@Injectable({ providedIn: 'root' })
export class CompletionSaver {
  private readonly tasks = inject(TaskService);
  private readonly pending = new Map<number, Pending>();

  /**
   * Asks for the task to end up done (or not). `current` is whether it is done right now, before
   * this click; only the first click of a run counts it, as the state on the server.
   */
  set(taskId: number, done: boolean, current: boolean, handlers: CompletionHandlers = {}): void {
    const waiting = this.pending.get(taskId);
    if (waiting) clearTimeout(waiting.timer);
    const original = waiting?.original ?? current;

    if (done === original) {
      this.pending.delete(taskId);
      handlers.cancelled?.();
      return;
    }

    const send = () => {
      this.pending.delete(taskId);
      this.send(taskId, done, handlers);
    };
    if (completionSave.delayMs <= 0) {
      send();
      return;
    }
    this.pending.set(taskId, { original, timer: setTimeout(send, completionSave.delayMs) });
  }

  private send(taskId: number, done: boolean, handlers: CompletionHandlers): void {
    handlers.sending?.();
    this.tasks.update(taskId, { completedAt: done ? new Date().toISOString() : null }).subscribe({
      next: (response) => {
        handlers.saved?.(response);
        handlers.finished?.();
      },
      error: (error: unknown) => {
        handlers.failed?.(error);
        handlers.finished?.();
      },
    });
  }
}
