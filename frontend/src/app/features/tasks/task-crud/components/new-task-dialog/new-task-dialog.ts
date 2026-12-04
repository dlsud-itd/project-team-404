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
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NewTaskDialog implements OnDestroy {
  /** The task was saved. The popup has already closed, and the app is opening the new task. */
  readonly created = output<Task>();
  readonly updated = output<Task>();
  readonly closed = output<void>();
  readonly taskId = input<number | null>(null);

  private readonly store = inject(TasksStore);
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
   * Closes the popup and lets the page add the task, then takes the user to it: its project's
   * task list, with the task open in its edit popup.
   */
  protected onCreated(task: Task): void {
    const store = this.store;
    this.close();
    this.created.emit(task);
    // Opens even when the list was already showing (that navigation is skipped, not true), or
    // when it was refused: the popup works over any page.
    const open = () => store.openRequest.set(task.taskId);
    void this.router.navigate(['/projects', task.projectId, 'tasks']).then(open, open);
  }

  protected closeAndEmit(): void {
    this.close();
    this.closed.emit();
  }
}
