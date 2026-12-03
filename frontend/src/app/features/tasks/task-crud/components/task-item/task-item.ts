import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { ToastService } from '../../../../../shared/services/toast.service';
import { SessionService } from '../../../../auth/session/session.service';
import { PrioritiesStore } from '../../../../settings/state/priorities.store';
import type { Task } from '../../../shared/types/task.types';
import { TaskDateLabel } from '../../../shared/components/task-date-label/task-date-label';
import { taskDueDate } from '../../../shared/utils/task-due-date.util';
import { TaskPressDirective } from '../../../shared/directives/task-press.directive';
import { availableOnLabel, occurrenceAvailableOn } from '../../../shared/utils/occurrence-due.util';
import { TaskActionsService } from '../../../task-actions/task-actions.service';
import type { TaskMenuOrigin } from '../../../task-actions/task-actions.types';
import { taskActionTarget } from '../../../task-actions/utils/task-action-target.util';
import { instantToDate, userTimeZone } from '../../../task-scheduling/utils/date-format.util';
import { recurrenceSummary } from '../../../task-scheduling/utils/recurrence-label.util';
import { StreakBadge } from '../../../task-streaks/components/streak-badge/streak-badge';
import { mapTaskError } from '../../mappers/task-error.mapper';
import { TaskService } from '../../services/task.service';

@Component({
  selector: 'app-task-item',
  imports: [RouterLink, StreakBadge, TaskDateLabel, TaskPressDirective],
  template: `
    <article
      class="item"
      appTaskPress
      (taskMenu)="openMenu($event)"
      (taskHold)="start()"
      [class.done]="done()"
      [attr.data-priority]="task().priorityId"
      [style.--priority-accent]="tone().accent"
      [attr.title]="'Priority: ' + tone().name"
    >
      <input
        #box
        type="checkbox"
        class="check task-checkbox"
        [style.--priority-accent]="checkboxColor()"
        [checked]="done()"
        [disabled]="busy() || notDue() !== null"
        [attr.title]="notDue()"
        [attr.aria-label]="'Mark ' + task().title + (done() ? ' incomplete' : ' complete')"
        (change)="toggleCompleted(box)"
      />
      <div class="body">
        <h3 class="title">
          <a
            class="open strike-sweep"
            [routerLink]="['/projects', task().projectId, 'tasks', task().taskId, 'edit']"
            >{{ task().title }}</a
          >
        </h3>
        @if (notDue(); as label) {
          <p class="not-due">{{ label }}</p>
        }
        <span class="visually-hidden">{{ tone().name }} priority</span>
        @if (task().description; as description) {
          <p class="description">{{ description }}</p>
        }

        <p class="meta">
          <span class="priority-name" aria-hidden="true">{{ tone().name }}</span>
          @if (task().isRecurring) {
            <!-- A repeat is one day long: it is due on the day it falls on. -->
            @if (dueDate(); as due) {
              <span class="due"
                >Due
                <app-task-date-label [class.overdue]="isOverdue()" [date]="due" [today]="today()" />
              </span>
            }
          } @else {
            @if (task().scheduledDate; as scheduled) {
              <span class="scheduled"
                >Starts <app-task-date-label [date]="scheduled" [today]="today()"
              /></span>
            }
            @if (task().dueDate; as due) {
              <span class="due"
                >Ends
                <app-task-date-label [class.overdue]="isOverdue()" [date]="due" [today]="today()" />
              </span>
            }
          }
          @if (repeats(); as repeats) {
            <span class="badge">{{ repeats }}</span>
          }
          @if (task().isRecurring) {
            <app-streak-badge [task]="task()" />
          }
          @if (task().status; as status) {
            <span class="badge" [class.complete]="done()">{{ status.name }}</span>
          } @else if (done()) {
            <span class="badge complete">Done</span>
          }
        </p>

        @if (task().labels.length) {
          <ul class="labels" aria-label="Labels">
            @for (label of task().labels; track label.labelId) {
              <li
                class="label"
                [class.archived]="label.isArchived"
                [attr.title]="label.isArchived ? label.name + ' (archived)' : null"
              >
                {{ label.name }}
              </li>
            }
          </ul>
        }
      </div>

      <button
        #more
        type="button"
        class="task-more"
        aria-haspopup="menu"
        [attr.aria-label]="'Actions for ' + task().title"
        title="Actions"
        (click)="openMenu(more)"
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="3.5" cy="8" r="1.25" />
          <circle cx="8" cy="8" r="1.25" />
          <circle cx="12.5" cy="8" r="1.25" />
        </svg>
      </button>
    </article>
  `,
  styles: `
    :host {
      display: block;
    }
    .item {
      display: flex;
      align-items: flex-start;
      gap: 0.75rem;
      padding: 0.875rem 1rem 0.875rem 1.125rem;
      border: 1px solid var(--divider);
      border-radius: 0.5rem;
      background-color: var(--theme-surface);
      transition: background-color var(--duration-fast) var(--ease-out);
      &:hover {
        background-color: color-mix(in srgb, var(--theme-surface), var(--theme-text) 3%);
      }
    }
    .body {
      flex: 1;
      min-width: 0;
    }
    .title {
      margin: 0;
      font-size: var(--text-md);
      font-weight: 600;
      overflow-wrap: anywhere;
    }
    .description {
      margin: 0.25rem 0 0;
      color: var(--ink-muted);
      font-size: var(--text-sm);
      overflow-wrap: anywhere;
      white-space: pre-line;
    }
    .meta {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem 0.75rem;
      margin: 0.375rem 0 0;
      color: var(--ink-muted);
      font-size: var(--text-xs);
    }
    /* A small square in the priority color, then its name. */
    .priority-name {
      display: inline-flex;
      align-items: center;
      gap: 0.375rem;
      color: var(--ink);
      &::before {
        content: '';
        width: 0.5rem;
        height: 0.5rem;
        border-radius: 2px;
        background: var(--priority-accent, var(--priority-none-accent));
      }
    }
    .badge {
      padding: 0 0.375rem;
      border-radius: 0.375rem;
      background: var(--active-bg);
      color: var(--ink-muted);
      font-weight: 500;
    }
    .complete {
      color: var(--success);
    }
    .labels {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem;
      margin: 0.375rem 0 0;
      padding: 0;
      list-style: none;
    }
    .label {
      padding: 0 0.5rem;
      border: 1px solid var(--divider);
      border-radius: 0.375rem;
      font-size: var(--text-xs);
      &.archived {
        border-style: dashed;
        color: var(--ink-muted);
        opacity: 0.6;
      }
    }
    .check {
      margin-top: 0.1875rem;
    }
    .open {
      color: inherit;
      text-decoration: none;
      &:hover {
        text-decoration: underline;
        text-underline-offset: 2px;
      }
      &:focus-visible {
        outline: 2px solid var(--theme-primary);
        outline-offset: 2px;
        border-radius: 2px;
      }
    }
    .done .title {
      color: var(--ink-muted);
    }
    .not-due {
      margin: 0.125rem 0 0;
      color: var(--ink-muted);
      font-size: var(--text-xs);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TaskItem {
  readonly task = input.required<Task>();

  private readonly session = inject(SessionService);
  private readonly actions = inject(TaskActionsService);
  private readonly tasksApi = inject(TaskService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly busy = signal(false);

  protected readonly done = computed(() => this.task().completedAt !== null);
  protected readonly today = computed(() =>
    instantToDate(new Date().toISOString(), userTimeZone(this.session.currentUser()?.timezone)),
  );
  /** The due date; a repeating task is due on its occurrence day. */
  protected readonly dueDate = computed(() => taskDueDate(this.task()));
  protected readonly isOverdue = computed(() => {
    const task = this.task();
    const due = this.dueDate();
    return !task.completedAt && due !== null && due < this.today();
  });
  private readonly priorities = inject(PrioritiesStore);
  /** The color and name of the task's priority marker. */
  protected readonly tone = computed(() => this.priorities.toneOf(this.task().priorityId));
  protected readonly checkboxColor = computed(() =>
    this.priorities.checkboxColorOf(this.task().priorityId),
  );
  /** "Available on …" for a repeat that can't be completed yet, else null. */
  protected readonly notDue = computed(() => {
    const task = this.task();
    const availableOn = occurrenceAvailableOn(
      {
        isRecurring: task.isRecurring,
        done: this.done(),
        occurrence: task.dueDate ?? task.scheduledDate,
      },
      this.today(),
    );
    return availableOn ? availableOnLabel(availableOn) : null;
  });

  /**
   * Ticks or unticks the task. The server moves it to the default Complete status, or back to
   * the default Todo status.
   */
  protected toggleCompleted(checkbox: HTMLInputElement): void {
    // The box ticks itself on click; it should only change once the save succeeds.
    const restore = () => (checkbox.checked = this.done());
    if (this.busy() || this.notDue()) {
      restore();
      return;
    }
    const task = this.task();
    this.busy.set(true);
    this.tasksApi
      .update(task.taskId, { completedAt: this.done() ? null : new Date().toISOString() })
      .pipe(
        finalize(() => this.busy.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        error: (error: unknown) => {
          restore();
          this.toast.error(mapTaskError(error).message);
        },
      });
  }

  protected openMenu(origin: TaskMenuOrigin): void {
    this.actions.openMenu(taskActionTarget(this.task()), origin);
  }

  /** Holding the task moves it to the default In progress status. */
  protected start(): void {
    if (this.task().status?.category === 'in_progress') return;
    this.actions.setDefaultStatus(taskActionTarget(this.task()), 'in_progress');
  }

  protected readonly repeats = computed(() => {
    const { recurrence, recurrenceDays, recurrenceEndDate, recurrenceInterval } = this.task();
    return recurrenceSummary(
      recurrence,
      recurrenceDays,
      recurrenceEndDate,
      undefined,
      recurrenceInterval ?? 1,
    );
  });
}
