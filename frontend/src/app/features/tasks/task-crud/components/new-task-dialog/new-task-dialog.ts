import { CdkTrapFocus } from '@angular/cdk/a11y';
import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  type OnDestroy,
  afterNextRender,
  inject,
  input,
  output,
} from '@angular/core';
import { Router } from '@angular/router';
import { ProjectsStore } from '../../../../projects/shared/state/projects.store';
import { TasksStore } from '../../../shared/state/tasks.store';
import type { Task } from '../../../shared/types/task.types';
import { TaskForm } from '../../task-form/task-form';

/**
 * The task form as a popup. Clicking outside does nothing, so a stray click can't lose what was
 * typed; Cancel and Escape close it.
 */
@Component({
  selector: 'app-new-task-dialog',
  imports: [CdkTrapFocus, TaskForm],
  template: `
    <div class="backdrop"></div>
    <div
      class="dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-task-title"
      cdkTrapFocus
    >
      <app-task-form
        [editTaskId]="taskId()"
        (closed)="closeAndEmit()"
        (created)="onCreated($event)"
        (updated)="closeAndEmit(); updated.emit($event)"
      />
    </div>
  `,
  styles: `
    :host {
      position: fixed;
      inset: 0;
      z-index: 100;
      display: grid;
      place-items: center;
      padding: 1rem;
    }
    .backdrop {
      position: absolute;
      inset: 0;
      background: rgb(29 23 20 / 0.45);
    }
    .dialog {
      position: relative;
      box-sizing: border-box;
      width: min(36rem, 100%);
      max-height: calc(100dvh - 2rem);
      padding: 1.5rem;
      overflow-y: auto;
      border-radius: 1rem;
      background: var(--theme-surface);
      color: var(--theme-text);
      box-shadow: var(--elevation-2);
    }
    @media (max-width: 30rem) {
      :host {
        padding: 0.5rem;
      }
      .dialog {
        max-height: calc(100dvh - 1rem);
        padding: 1rem;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NewTaskDialog implements OnDestroy {
  /** The task was saved and the popup has closed. */
  readonly created = output<Task>();
  readonly updated = output<Task>();
  readonly closed = output<void>();
  readonly taskId = input<number | null>(null);

  private readonly store = inject(TasksStore);
  private readonly projects = inject(ProjectsStore);
  private readonly router = inject(Router);
  /** What had focus when the popup opened, so closing can hand it back. */
  private readonly opener = inject(DOCUMENT).activeElement as HTMLElement | null;

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    afterNextRender(() => host.querySelector<HTMLElement>('#task-title')?.focus());
  }

  ngOnDestroy(): void {
    this.close();
    this.opener?.focus();
  }

  protected close(): void {
    this.store.creating.set(null);
  }

  /**
   * Closes the popup and lets the page add the task, then takes the user to its destination:
   * the Inbox tab or the project's Tasks tab (matching the sidebar).
   */
  protected onCreated(task: Task): void {
    const isInbox =
      !task.projectId ||
      this.projects.inbox()?.projectId === task.projectId ||
      this.projects.byId(task.projectId)?.isInbox === true;
    const queryParams = isInbox ? { tab: 'inbox' } : { tab: 'tasks', project: task.projectId };
    this.close();
    this.created.emit(task);
    void this.router.navigate(['/home'], { queryParams });
  }

  protected closeAndEmit(): void {
    this.close();
    this.closed.emit();
  }
}
