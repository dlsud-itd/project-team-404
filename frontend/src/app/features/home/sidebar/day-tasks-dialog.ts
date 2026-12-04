import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { ProjectsStore } from '../../projects/shared/state/projects.store';
import { PrioritiesStore } from '../../settings/state/priorities.store';
import { DashboardStore, type Task } from '../dashboard.store';
import { CompletionSaver } from '../../tasks/shared/services/completion-saver';

/**
 * What a day in the sidebar calendar holds: its tasks, with "Add task" for that day and
 * "View all" to open them in the Tasks page. Opened as a modal dialog; Escape or the backdrop
 * closes it.
 */
@Component({
  selector: 'app-day-tasks-dialog',
  template: `
    <dialog
      #dialog
      class="day-dialog"
      aria-labelledby="day-dialog-title"
      (close)="closed.emit()"
      (click)="closeOnBackdrop($event)"
    >
      <header class="head">
        <div>
          <h2 id="day-dialog-title">{{ heading() }}</h2>
          <p class="count">{{ countText() }}</p>
        </div>
        <button type="button" class="close" aria-label="Close" (click)="dialog.close()">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8" /></svg>
        </button>
      </header>

      <ul class="tasks">
        @for (task of tasks(); track task.id) {
          <li class="task" [class.done]="task.done">
            <button
              type="button"
              class="circle"
              role="checkbox"
              [attr.aria-checked]="task.done"
              [attr.aria-label]="(task.done ? 'Mark not done: ' : 'Mark done: ') + task.title"
              [title]="'Priority: ' + priorities.nameOf(task.priorityId)"
              [disabled]="saving().has(task.id)"
              [style.--priority-color]="priorities.checkboxColorOf(task.priorityId)"
              (click)="toggleDone(task)"
            >
              <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7" /></svg>
            </button>
            <span class="title">{{ task.title }}</span>
            @if (projectName(task); as project) {
              <span class="project">{{ project }}</span>
            }
          </li>
        }
      </ul>

      <footer class="actions">
        <button type="button" class="secondary" (click)="viewAll.emit(date())">View all</button>
        <button type="button" class="primary" (click)="addTask.emit(date())">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10" /></svg>
          Add task
        </button>
      </footer>
    </dialog>
  `,
  styles: `
    .day-dialog {
      width: min(24rem, calc(100vw - 2rem));
      max-height: min(32rem, calc(100dvh - 2rem));
      padding: 1rem;
      border: 0;
      border-radius: 0.875rem;
      background: var(--theme-surface);
      color: var(--ink);
      box-shadow: var(--elevation-2);
      animation: day-in var(--duration-fast) var(--ease-out);
      &::backdrop {
        background: rgb(0 0 0 / 0.3);
      }
      &[open] {
        display: flex;
        flex-direction: column;
      }
    }
    @keyframes day-in {
      from {
        opacity: 0;
        transform: translateY(0.375rem) scale(0.98);
      }
    }
    .head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 1rem;
      margin-bottom: 0.75rem;
    }
    h2 {
      margin: 0;
      font-size: var(--text-lg);
      font-weight: 650;
    }
    .count {
      margin: 0.125rem 0 0;
      color: var(--ink-muted);
      font-size: var(--text-sm);
    }
    .close {
      display: grid;
      place-items: center;
      width: 2rem;
      height: 2rem;
      padding: 0;
      border: 0;
      border-radius: 0.5rem;
      background: none;
      color: var(--ink-muted);
      cursor: pointer;
      &:hover {
        background: var(--hover-bg);
        color: var(--ink);
      }
      svg {
        width: 0.875rem;
        height: 0.875rem;
        stroke: currentColor;
        stroke-width: 1.75;
        stroke-linecap: round;
      }
    }
    .tasks {
      display: flex;
      flex-direction: column;
      gap: 0.125rem;
      min-height: 0;
      margin: 0 -0.25rem;
      padding: 0;
      overflow-y: auto;
      list-style: none;
    }
    .task {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      min-height: 2.5rem;
      padding: 0.375rem 0.5rem;
      border-radius: 0.5rem;
      font-size: var(--text-base);
    }
    .circle {
      display: grid;
      flex: none;
      place-items: center;
      box-sizing: border-box;
      padding: 0;
      cursor: pointer;
      transition:
        background var(--duration-fast) var(--ease-out),
        box-shadow var(--duration-fast) var(--ease-out);
      &:hover:not(:disabled) {
        box-shadow: 0 0 0 2px
          color-mix(in srgb, var(--priority-color, var(--priority-none-accent)) 22%, transparent);
      }
      &:disabled {
        cursor: progress;
        opacity: 0.6;
      }
      width: 1.125rem;
      height: 1.125rem;
      border: 1.5px solid var(--priority-color, var(--priority-none-accent));
      border-radius: 50%;
      background: color-mix(
        in srgb,
        var(--priority-color, var(--priority-none-accent)) 14%,
        var(--theme-surface)
      );
      svg {
        width: 80%;
        height: 80%;
        fill: none;
        stroke: transparent;
        stroke-width: 2;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
    }
    .done .circle {
      background: var(--priority-color, var(--priority-none-accent));
      svg {
        stroke: #fff;
      }
    }
    .title {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .done .title {
      color: var(--ink-muted);
      text-decoration: line-through;
    }
    .project {
      flex: none;
      max-width: 40%;
      overflow: hidden;
      color: var(--ink-muted);
      font-size: var(--text-xs);
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.5rem;
      margin-top: 1rem;
      padding-top: 0.75rem;
      border-top: 1px solid var(--divider);
    }
    .primary,
    .secondary {
      display: inline-flex;
      align-items: center;
      gap: 0.375rem;
      height: var(--btn-height);
      padding: 0 var(--btn-padding-x);
      border-radius: var(--btn-radius);
      font: inherit;
      font-size: var(--btn-font-size);
      font-weight: var(--btn-weight);
      cursor: pointer;
    }
    .secondary {
      border: 1px solid var(--divider);
      background: var(--theme-surface);
      color: var(--ink);
      &:hover {
        background: var(--hover-bg);
      }
    }
    .primary {
      border: 0;
      background: var(--theme-primary);
      color: #fff;
      &:hover {
        filter: brightness(1.08);
      }
      svg {
        width: 0.875rem;
        height: 0.875rem;
        stroke: currentColor;
        stroke-width: 2;
        stroke-linecap: round;
      }
    }
    button:focus-visible {
      outline: 2px solid var(--theme-primary);
      outline-offset: 2px;
    }
    @media (prefers-reduced-motion: reduce) {
      .day-dialog {
        animation: none;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DayTasksDialog {
  /** The day, YYYY-MM-DD. */
  readonly date = input.required<string>();
  readonly addTask = output<string>();
  readonly viewAll = output<string>();
  readonly closed = output<void>();

  private readonly store = inject(DashboardStore);
  protected readonly priorities = inject(PrioritiesStore);
  private readonly projects = inject(ProjectsStore);
  private readonly completion = inject(CompletionSaver);
  /** A task's completedAt before the user started ticking it, to put back on undo or failure. */
  private readonly beforeTick = new Map<number, string | null>();
  /** Tasks whose tick is being saved. */
  protected readonly saving = signal<ReadonlySet<number>>(new Set());
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  /** Open tasks first, then done ones, each in priority order. */
  protected readonly tasks = computed(() =>
    [...(this.store.tasksByDay().get(this.date()) ?? [])].sort(
      (a, b) =>
        Number(a.done) - Number(b.done) || (a.prioritySortOrder ?? 0) - (b.prioritySortOrder ?? 0),
    ),
  );

  protected readonly heading = computed(() => {
    const [year, month, day] = this.date().split('-').map(Number);
    return new Date(year, month - 1, day).toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
    });
  });

  protected readonly countText = computed(() => {
    const tasks = this.tasks();
    const open = tasks.filter((task) => !task.done).length;
    const word = (count: number) => (count === 1 ? '1 task' : `${count} tasks`);
    if (!open) return `All done · ${word(tasks.length)}`;
    return open === tasks.length
      ? `${word(open)} to do`
      : `${word(open)} to do, ${tasks.length - open} done`;
  });

  constructor() {
    afterNextRender(() => {
      const dialog = this.dialog().nativeElement;
      // showModal is missing in some test environments; the dialog then just shows.
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    });
  }

  /**
   * Ticks a task off (or back on) at once. The save waits until the user stops clicking (see
   * CompletionSaver); ticking it back, or a failure, puts it back as it was.
   */
  protected toggleDone(task: Task): void {
    if (this.saving().has(task.id)) return;
    if (!this.beforeTick.has(task.id)) {
      // Putting back a done task restores the day it was done.
      this.beforeTick.set(
        task.id,
        task.done
          ? new Date(
              `${task.doneOn ?? new Date().toISOString().slice(0, 10)}T12:00:00`,
            ).toISOString()
          : null,
      );
    }
    const original = this.beforeTick.get(task.id) ?? null;
    const done = !task.done;
    this.store.setTaskCompletion(task.id, done ? new Date().toISOString() : null);
    const restore = () => {
      this.beforeTick.delete(task.id);
      this.store.setTaskCompletion(task.id, original);
    };
    this.completion.set(task.id, done, task.done, {
      sending: () => this.saving.update((ids) => new Set(ids).add(task.id)),
      finished: () =>
        this.saving.update((ids) => {
          const next = new Set(ids);
          next.delete(task.id);
          return next;
        }),
      cancelled: restore,
      failed: restore,
      saved: () => this.beforeTick.delete(task.id),
    });
  }

  protected projectName(task: Task): string | null {
    const project = this.projects.projects().find((item) => item.projectId === task.projectId);
    if (!project) return null;
    return project.isInbox ? 'Inbox' : project.name;
  }

  /** A click on the dialog element itself, outside its content box, is on the backdrop. */
  protected closeOnBackdrop(event: MouseEvent): void {
    const dialog = this.dialog().nativeElement;
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    const inside =
      event.clientX >= box.left &&
      event.clientX <= box.right &&
      event.clientY >= box.top &&
      event.clientY <= box.bottom;
    if (!inside) dialog.close();
  }
}
