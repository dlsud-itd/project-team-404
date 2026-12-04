import {
  createBlockScrollStrategy,
  createFlexibleConnectedPositionStrategy,
  createGlobalPositionStrategy,
  createOverlayRef,
  type OverlayRef,
} from '@angular/cdk/overlay';
import { ComponentPortal } from '@angular/cdk/portal';
import { DOCUMENT } from '@angular/common';
import { Injectable, Injector, inject } from '@angular/core';
import { ModalUrlService } from '../../../shared/services/modal-url.service';
import { ToastService } from '../../../shared/services/toast.service';
import { ArchiveUndoService } from '../../archive/services/archive-undo.service';
import { SessionService } from '../../auth/session/session.service';
import type { Project } from '../../projects/shared/types/project.types';
import { StatusesStore } from '../../settings/state/statuses.store';
import type { StatusCategory } from '../../settings/types/settings.types';
import { PrioritiesStore } from '../../settings/state/priorities.store';
import { LabelService } from '../task-organization/services/label.service';
import type { TaskLabel } from '../shared/types/task.types';
import { type Observable, tap } from 'rxjs';
import { NewTaskDialog } from '../task-crud/components/new-task-dialog/new-task-dialog';
import { mapTaskError } from '../task-crud/mappers/task-error.mapper';
import { TaskService } from '../task-crud/services/task.service';
import { TasksStore } from '../shared/state/tasks.store';
import { TaskSchedulingService } from '../task-scheduling/services/task-scheduling.service';
import { instantToDate, userTimeZone } from '../task-scheduling/utils/date-format.util';
import { TaskActionsMenu } from './task-actions-menu/task-actions-menu';
import type {
  RescheduleChoice,
  TaskActionHooks,
  TaskActionTarget,
  TaskMenuOrigin,
} from './task-actions.types';
import { rescheduleTarget, shortDayLabel } from './utils/reschedule-date.util';

/** Below this width, or on touch screens, the menu opens as a sheet from the bottom. */
const SHEET_QUERY = '(max-width: 40rem), (pointer: coarse)';

/**
 * Quick actions on a single task, shared by the list, table, board and timeline views: the task
 * actions menu (Edit, Change status, Move to, Reschedule, Archive), the checkbox, and
 * hold-to-start. Each view passes the task and hooks to keep its own list in step.
 */
@Injectable({ providedIn: 'root' })
export class TaskActionsService {
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);
  private readonly tasks = inject(TaskService);
  private readonly tasksStore = inject(TasksStore);
  private readonly scheduling = inject(TaskSchedulingService);
  private readonly statuses = inject(StatusesStore);
  private readonly archiveUndo = inject(ArchiveUndoService);
  private readonly session = inject(SessionService);
  private readonly toast = inject(ToastService);
  private readonly modalUrl = inject(ModalUrlService);
  private readonly priorities = inject(PrioritiesStore);
  private readonly labels = inject(LabelService);

  private menuRef: OverlayRef | null = null;
  private dialogRef: OverlayRef | null = null;
  private editingTaskId: number | null = null;
  /** What had focus when the menu opened, so closing it can hand focus back. */
  private returnFocus: HTMLElement | null = null;

  /** Today in the user's timezone, YYYY-MM-DD. */
  today(): string {
    return instantToDate(
      new Date().toISOString(),
      userTimeZone(this.session.currentUser()?.timezone),
    );
  }

  // ---- Menu -------------------------------------------------------------------------------

  openMenu(target: TaskActionTarget, origin: TaskMenuOrigin, hooks: TaskActionHooks = {}): void {
    this.closeMenu(false);

    const view = this.document.defaultView;
    const sheet = typeof view?.matchMedia === 'function' && view.matchMedia(SHEET_QUERY).matches;
    this.returnFocus =
      origin instanceof HTMLElement ? origin : (this.document.activeElement as HTMLElement | null);

    const ref = createOverlayRef(this.injector, {
      hasBackdrop: true,
      backdropClass: sheet ? 'task-actions-backdrop' : 'cdk-overlay-transparent-backdrop',
      panelClass: sheet ? 'task-actions-sheet' : 'task-actions-popover',
      scrollStrategy: createBlockScrollStrategy(this.injector),
      positionStrategy: sheet
        ? createGlobalPositionStrategy(this.injector).bottom('0').centerHorizontally()
        : createFlexibleConnectedPositionStrategy(this.injector, origin)
            .withFlexibleDimensions(false)
            .withPush(true)
            .withViewportMargin(8)
            .withPositions([
              {
                originX: 'start',
                originY: 'bottom',
                overlayX: 'start',
                overlayY: 'top',
                offsetY: 4,
              },
              { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 4 },
              {
                originX: 'start',
                originY: 'top',
                overlayX: 'start',
                overlayY: 'bottom',
                offsetY: -4,
              },
              { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom', offsetY: -4 },
            ]),
    });
    this.menuRef = ref;

    const menu = ref.attach(new ComponentPortal(TaskActionsMenu, null, this.injector));
    menu.setInput('target', target);
    menu.setInput('hooks', hooks);
    menu.setInput('sheet', sheet);
    menu.instance.closed.subscribe(() => this.closeMenu());
    ref.backdropClick().subscribe(() => this.closeMenu());
    ref.keydownEvents().subscribe((event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        menu.instance.escape();
      }
    });
    ref.detachments().subscribe(() => {
      if (this.menuRef === ref) this.menuRef = null;
    });
  }

  /** Closes the menu; focus goes back to where it was unless another dialog takes over. */
  closeMenu(restoreFocus = true): void {
    const ref = this.menuRef;
    this.menuRef = null;
    ref?.dispose();
    if (restoreFocus && this.returnFocus?.isConnected) this.returnFocus.focus();
    this.returnFocus = null;
  }

  // ---- Actions ----------------------------------------------------------------------------

  /** Opens the task's edit form as a popup. */
  edit(target: TaskActionTarget, hooks: TaskActionHooks = {}): void {
    if (this.dialogRef && this.editingTaskId === target.taskId) return;
    this.closeMenu(false);
    this.dialogRef?.dispose();
    const ref = createOverlayRef(this.injector, {
      scrollStrategy: createBlockScrollStrategy(this.injector),
    });
    this.dialogRef = ref;
    this.editingTaskId = target.taskId;
    this.modalUrl.open({ modal: 'edit-task', id: target.taskId });
    const dialog = ref.attach(new ComponentPortal(NewTaskDialog, null, this.injector));
    dialog.setInput('taskId', target.taskId);
    const close = () => {
      if (this.dialogRef === ref) {
        this.dialogRef = null;
        this.editingTaskId = null;
      }
      ref.dispose();
      this.modalUrl.close('edit-task');
    };
    // The dialog says "closed" just before "updated", so wait a tick before tearing it down.
    dialog.instance.closed.subscribe(() => queueMicrotask(close));
    dialog.instance.updated.subscribe(() => hooks.changed?.());
  }

  /** Closes the open edit-task popup (e.g. when the browser Back button pops its URL state). */
  closeEdit(): void {
    const ref = this.dialogRef;
    this.dialogRef = null;
    this.editingTaskId = null;
    ref?.dispose();
  }

  /** Moves the task to a status, marking it done or not done to match the status's category. */
  setStatus(target: TaskActionTarget, statusId: number, hooks: TaskActionHooks = {}): void {
    const status = this.statuses.byId(statusId);
    if (
      statusId === target.statusId &&
      (!status || (status.category === 'complete') === target.isDone)
    ) {
      return;
    }
    if (hooks.overrideStatus) {
      hooks.overrideStatus(statusId);
      return;
    }
    this.tasks.update(target.taskId, { statusId }).subscribe({
      next: (response) => {
        this.tasksStore.patch(target.taskId, {
          completedAt: response.isDone ? (response.doneAt ?? new Date().toISOString()) : null,
        });
        if (response.isDone !== target.isDone) {
          this.tasks.announceCompletion({
            taskId: target.taskId,
            completedAt: response.doneAt,
            ...(response.statusId === undefined ? {} : { statusId: response.statusId }),
            ...(response.status === undefined ? {} : { status: response.status }),
          });
        } else if (status) {
          this.toast.neutral(`“${target.title}” moved to ${status.name}`);
        }
        hooks.changed?.();
      },
      error: (error: unknown) =>
        this.toast.error(
          `Couldn't change the status of “${target.title}”. ${mapTaskError(error).message}`,
        ),
    });
  }

  /** Moves the task to its category's default status (hold-to-start uses 'in_progress'). */
  setDefaultStatus(
    target: TaskActionTarget,
    category: StatusCategory,
    hooks: TaskActionHooks = {},
  ): void {
    this.statuses.loadDefault(category).subscribe({
      next: (status) => {
        if (!status) {
          this.toast.error('There is no status in that category. Add one in Settings.');
          return;
        }
        this.setStatus(target, status.id, hooks);
      },
      error: () => this.toast.error("Couldn't load your statuses. Please try again."),
    });
  }

  setPriority(target: TaskActionTarget, priorityId: number, hooks: TaskActionHooks = {}): void {
    if (priorityId === target.priorityId) return;
    this.tasks.update(target.taskId, { priorityId }).subscribe({
      next: () => {
        this.toast.neutral(
          `“${target.title}” set to ${this.priorities.nameOf(priorityId)} priority`,
        );
        hooks.changed?.();
      },
      error: (error: unknown) =>
        this.toast.error(
          `Couldn't change the priority of “${target.title}”. ${mapTaskError(error).message}`,
        ),
    });
  }

  /**
   * Puts exactly these labels on the task and returns its labels as saved. The menu calls it on
   * each tick and refreshes the view once when it closes.
   */
  setLabels(
    target: TaskActionTarget,
    currentLabelIds: readonly number[],
    labelIds: readonly number[],
  ): Observable<TaskLabel[]> {
    return this.labels
      .syncTaskLabels(target.taskId, [...currentLabelIds], [...labelIds])
      .pipe(tap((labels) => this.tasksStore.patch(target.taskId, { labels })));
  }

  /** Announces when a label is applied to or removed from a task. */
  labelsUpdated(target: TaskActionTarget, added: boolean, labelName?: string): void {
    if (added) {
      this.toast.neutral(
        labelName
          ? `Label “${labelName}” applied to “${target.title}”`
          : `Label applied to “${target.title}”`,
      );
    } else {
      this.toast.neutral(
        labelName
          ? `Label “${labelName}” removed from “${target.title}”`
          : `Label removed from “${target.title}”`,
      );
    }
  }

  /** Shows why a label change failed. */
  labelsFailed(target: TaskActionTarget, error: unknown): void {
    this.toast.error(
      `Couldn't update the labels of “${target.title}”. ${mapTaskError(error).message}`,
    );
  }

  moveToProject(target: TaskActionTarget, project: Project, hooks: TaskActionHooks = {}): void {
    if (project.projectId === target.projectId) return;
    this.tasks.update(target.taskId, { projectId: project.projectId }).subscribe({
      next: () => {
        this.toast.neutral(
          `“${target.title}” moved to ${project.isInbox ? 'Inbox' : project.name}`,
        );
        hooks.changed?.();
      },
      error: (error: unknown) =>
        this.toast.error(`Couldn't move “${target.title}”. ${mapTaskError(error).message}`),
    });
  }

  reschedule(
    target: TaskActionTarget,
    /** A quick choice, or a day picked in the calendar. */
    choice: RescheduleChoice | { date: string },
    hooks: TaskActionHooks = {},
  ): void {
    const request =
      typeof choice === 'object'
        ? choice
        : choice === 'postpone'
          ? ({ postpone: true } as const)
          : { date: rescheduleTarget(choice, this.today()) };
    this.scheduling.reschedule(target.taskId, request).subscribe({
      next: (task) => {
        const day = target.isRecurring ? task.scheduledDate : task.dueDate;
        this.toast.neutral(
          day
            ? `“${target.title}” rescheduled to ${shortDayLabel(day)}`
            : `“${target.title}” rescheduled`,
        );
        hooks.changed?.();
      },
      error: (error: unknown) =>
        this.toast.error(`Couldn't reschedule “${target.title}”. ${mapTaskError(error).message}`),
    });
  }

  archive(target: TaskActionTarget, hooks: TaskActionHooks = {}): void {
    if (hooks.overrideArchive) {
      hooks.overrideArchive();
      return;
    }
    this.archiveUndo.archive(
      { kind: 'task', id: target.taskId, name: target.title },
      hooks.archive ?? {
        apply: () => this.tasksStore.patch(target.taskId, { isArchived: true }),
        rollback: () => this.tasksStore.patch(target.taskId, { isArchived: false }),
      },
    );
  }
}
