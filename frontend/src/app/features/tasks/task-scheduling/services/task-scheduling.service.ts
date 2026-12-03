import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, concat, last, map, of, tap } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import { toTask } from '../../task-crud/mappers/task.mapper';
import { TasksStore } from '../../shared/state/tasks.store';
import type { ApiTask, Task } from '../../shared/types/task.types';
import type { TaskRecurrence, TaskScheduleChanges } from '../types/task-scheduling.types';

/** The rest of a recurrence rule; a field left out is left as it is. */
export interface RecurrenceRuleDetails {
  recurrenceDays?: number[];
  recurrenceInterval?: number;
  recurrenceEndDate?: string | null;
}

/**
 * Start date, end date and recurrence calls for /api/tasks. Each returns the whole task, which
 * replaces the one in TasksStore. Always send the field: an empty body clears the value.
 */
@Injectable({ providedIn: 'root' })
export class TaskSchedulingService {
  private readonly http = inject(HttpClient);
  private readonly store = inject(TasksStore);
  private readonly baseUrl = `${environment.apiBaseUrl}/api/tasks`;

  /** PUT /api/tasks/{id}/schedule with a YYYY-MM-DD date, or null to clear it. */
  setScheduledDate(taskId: number, scheduledDate: string | null): Observable<Task> {
    return this.put(taskId, 'schedule', { scheduledDate });
  }

  /** PUT /api/tasks/{id}/due-date with a YYYY-MM-DD date, or null to clear it. */
  setDueDate(taskId: number, dueDate: string | null): Observable<Task> {
    return this.put(taskId, 'due-date', { dueDate });
  }

  /** PUT /api/tasks/{id}/recurrence, with the repeat days and end date that go with it. */
  setRecurrence(
    taskId: number,
    recurrence: TaskRecurrence,
    details: RecurrenceRuleDetails = {},
  ): Observable<Task> {
    return this.put(taskId, 'recurrence', { recurrence, ...details });
  }

  /**
   * PUT /api/tasks/{id}/reschedule. A one-off task's end date moves to `date` (its start is
   * pulled back when needed); a repeating task's occurrence moves to `date`, or with
   * `{ postpone: true }` to its next occurrence. The rest of a series is left alone.
   */
  reschedule(taskId: number, request: { date: string } | { postpone: true }): Observable<Task> {
    return this.put(taskId, 'reschedule', request);
  }

  /** GET /api/tasks/{id}/postpone-date: the day Postpone would move a repeating task to. */
  postponeDate(taskId: number): Observable<{ date: string }> {
    return this.http.get<{ date: string }>(`${this.baseUrl}/${taskId}/postpone-date`);
  }

  /** Sends each change in turn. If one fails the rest are not sent; earlier ones stay saved. */
  save(taskId: number, changes: TaskScheduleChanges): Observable<void> {
    const requests: Observable<Task>[] = [];
    const {
      scheduledDate,
      dueDate,
      recurrence,
      recurrenceDays,
      recurrenceInterval,
      recurrenceEndDate,
    } = changes;
    if (scheduledDate !== undefined) requests.push(this.setScheduledDate(taskId, scheduledDate));
    if (dueDate !== undefined) requests.push(this.setDueDate(taskId, dueDate));
    if (recurrence !== undefined) {
      requests.push(
        this.setRecurrence(taskId, recurrence, {
          ...(recurrenceDays === undefined ? {} : { recurrenceDays }),
          ...(recurrenceInterval === undefined ? {} : { recurrenceInterval }),
          ...(recurrenceEndDate === undefined ? {} : { recurrenceEndDate }),
        }),
      );
    }
    if (!requests.length) return of(undefined);
    return concat(...requests).pipe(
      last(),
      map(() => undefined),
    );
  }

  private put(taskId: number, path: string, body: object): Observable<Task> {
    return this.http.put<ApiTask>(`${this.baseUrl}/${taskId}/${path}`, body).pipe(
      map(toTask),
      tap((task) => this.store.upsert(task)),
    );
  }
}
