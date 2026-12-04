import { CdkDrag, CdkDragHandle, CdkDropList, type CdkDragDrop } from '@angular/cdk/drag-drop';
import { HttpErrorResponse } from '@angular/common/http';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { ModalUrlService } from '../../../shared/services/modal-url.service';
import { ToastService } from '../../../shared/services/toast.service';
import { ConfirmDialog } from '../../archive/components/confirm-dialog/confirm-dialog';
import { ArchiveUndoService } from '../../archive/services/archive-undo.service';
import { TasksStore } from '../../tasks/shared/state/tasks.store';
import { NameColorEditor } from '../components/name-color-editor/name-color-editor';
import { PrioritiesStore } from '../state/priorities.store';
import { NO_COLOR, type NameAndColor, type PriorityLevel } from '../types/settings.types';
import {
  SortMenu,
  type SortChange,
  type SortOption,
} from '../../tasks/task-organization/components/sort-menu/sort-menu';
import type { SortDirection } from '../../tasks/task-organization/types/task-query.types';
import { moveItem, taskCountLabel } from '../utils/reorder.util';

const SORT_OPTIONS: readonly SortOption[] = [
  { value: 'sortOrder', label: 'Custom' },
  { value: 'name', label: 'Name' },
];
/**
 * /priorities: the user's priority levels, their order, colors and default. Non-default levels
 * can be archived for recovery or deleted after confirmation with their tasks reassigned.
 */
@Component({
  selector: 'app-priority-settings',
  imports: [
    CdkDropList,
    CdkDrag,
    CdkDragHandle,
    ConfirmDialog,
    NameColorEditor,
    RouterLink,
    SortMenu,
  ],
  templateUrl: './priority-settings.html',
  styleUrl: '../components/settings-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PrioritySettings {
  protected readonly store = inject(PrioritiesStore);
  private readonly tasksStore = inject(TasksStore);
  private readonly toast = inject(ToastService);
  private readonly archiveUndo = inject(ArchiveUndoService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly createEditor = viewChild<NameColorEditor>('createEditor');

  protected readonly createOpen = signal(false);
  protected readonly creating = signal(false);
  protected readonly createError = signal<string | null>(null);
  protected readonly editingId = signal<number | null>(null);
  protected readonly saving = signal(false);
  protected readonly editError = signal<string | null>(null);
  protected readonly defaultingId = signal<number | null>(null);
  protected readonly deletingPriority = signal<PriorityLevel | null>(null);
  protected readonly deleting = signal(false);
  protected readonly deleteError = signal<string | null>(null);

  protected readonly announcement = signal('');
  protected readonly countLabel = taskCountLabel;
  protected readonly noColor = NO_COLOR;
  protected readonly sortOptions = SORT_OPTIONS;
  protected readonly sortBy = signal('sortOrder');
  protected readonly sortDirection = signal<SortDirection>('asc');
  protected readonly customOrder = computed(() => this.sortBy() === 'sortOrder');
  /** Each level's rank, 1 for the most important: its place in the saved order, not on screen. */
  protected readonly ranks = computed(
    () =>
      new Map(
        [...this.store.levels()]
          .sort((left, right) => left.sortOrder - right.sortOrder)
          .map((level, index) => [level.id, index + 1]),
      ),
  );
  protected readonly sortedLevels = computed(() => {
    const levels = [...this.store.levels()];
    if (this.customOrder()) return levels;
    const direction = this.sortDirection() === 'asc' ? 1 : -1;
    return levels.sort(
      (left, right) =>
        direction * left.name.localeCompare(right.name, undefined, { sensitivity: 'base' }) ||
        left.sortOrder - right.sortOrder,
    );
  });

  constructor() {
    // Fresh task counts each time the page opens.
    this.store.load();
    inject(ModalUrlService).bindBoolean('new-priority', this.createOpen);
  }

  /** Names a level may not take: every other level's, archived ones included. */
  protected takenNames(exceptId: number | null): string[] {
    return this.store
      .allLevels()
      .filter((level) => level.id !== exceptId)
      .map((level) => level.name);
  }

  protected create(input: NameAndColor): void {
    this.creating.set(true);
    this.createError.set(null);
    this.store
      .create(input)
      .pipe(
        finalize(() => this.creating.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (level) => {
          this.createEditor()?.reset();
          this.createOpen.set(false);
          this.announcement.set(`Priority “${level.name}” created.`);
          this.toast.info(`Priority “${level.name}” created`);
        },
        error: (error: unknown) => this.createError.set(saveError(error, input.name)),
      });
  }

  protected startEdit(level: PriorityLevel): void {
    this.editError.set(null);
    this.editingId.set(level.id);
  }

  protected cancelEdit(): void {
    const id = this.editingId();
    this.editingId.set(null);
    this.editError.set(null);
    if (id !== null) this.focusAfterRender(`priority-${id}-edit`);
  }

  protected saveEdit(level: PriorityLevel, input: NameAndColor): void {
    this.saving.set(true);
    this.editError.set(null);
    this.store
      .update(level.id, input)
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.editingId.set(null);
          this.focusAfterRender(`priority-${level.id}-edit`);
          this.toast.neutral(`Priority “${input.name}” saved`);
        },
        error: (error: unknown) => this.editError.set(saveError(error, input.name)),
      });
  }

  protected setDefault(level: PriorityLevel): void {
    if (this.defaultingId() !== null) return;
    this.defaultingId.set(level.id);
    this.store
      .setDefault(level.id)
      .pipe(
        finalize(() => this.defaultingId.set(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.announcement.set(`${level.name} is now the default priority.`);
          this.toast.info(`“${level.name}” is now the default priority`);
          this.focusAfterRender(`priority-${level.id}-edit`);
        },
        error: () =>
          this.toast.error(`Couldn't make “${level.name}” the default. Please try again.`),
      });
  }

  protected setSort(change: SortChange): void {
    this.sortBy.set(
      SORT_OPTIONS.some((option) => option.value === change.value) ? change.value : 'sortOrder',
    );
    this.sortDirection.set(change.direction);
  }

  protected drop(event: CdkDragDrop<PriorityLevel[]>): void {
    if (!this.customOrder() || !this.store.editable() || this.editingId() !== null) return;
    this.reorder(event.previousIndex, event.currentIndex);
  }

  /** The store shows the new order at once and rolls it back, with a toast, if saving fails. */
  private reorder(from: number, to: number): boolean {
    if (!this.customOrder() || !this.store.editable() || this.editingId() !== null) return false;
    const next = moveItem(this.store.levels(), from, to);
    if (!next) return false;
    this.store.reorder(next.map((level) => level.id));
    this.announcement.set(`${next[to].name} moved to position ${to + 1} of ${next.length}.`);
    return true;
  }

  /** Hides the level at once and offers Undo; it can still be deleted from the Archive. */
  protected archive(level: PriorityLevel): void {
    if (this.archiveBlocked(level)) return;
    this.archiveUndo.archive(
      { kind: 'priority', id: level.id, name: level.name },
      {
        apply: () => {
          this.store.setArchivedLocal(level.id, true);
          this.announcement.set(`Priority “${level.name}” archived.`);
        },
        rollback: () => this.store.setArchivedLocal(level.id, false),
      },
    );
  }

  protected archiveBlocked(level: PriorityLevel): string | null {
    if (level.isDefault) return 'Make another level the default before archiving this one';
    if (this.store.levels().length === 1) return 'You need at least one priority level';
    return null;
  }

  /**
   * Why a level can't be deleted, or null when it can. New tasks get the default level, and at
   * least one level has to stay in use.
   */
  protected deleteBlocked(level: PriorityLevel): string | null {
    if (level.isDefault) return 'Make another level the default before deleting this one';
    if (this.store.levels().length === 1) return 'You need at least one priority level';
    return null;
  }

  protected deleteMessage(level: PriorityLevel): string {
    const fallback = this.store.defaultLevel();
    return `Deleting “${level.name}” will permanently remove it. All tasks under this priority will return to the default priority (${fallback.name}).`;
  }

  protected askDelete(level: PriorityLevel): void {
    if (this.deleteBlocked(level)) return;
    this.deleteError.set(null);
    this.deletingPriority.set(level);
  }

  protected cancelDelete(): void {
    if (this.deleting()) return;
    this.deletingPriority.set(null);
    this.deleteError.set(null);
  }

  protected confirmDelete(): void {
    const level = this.deletingPriority();
    if (!level || this.deleting() || this.deleteBlocked(level)) return;
    const fallback = this.store.defaultLevel();
    this.deleting.set(true);
    this.deleteError.set(null);
    this.store
      .remove(level.id, fallback.id)
      .pipe(
        finalize(() => this.deleting.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.tasksStore.reassignPriority(level.id, fallback.id, fallback.sortOrder);
          this.deletingPriority.set(null);
          this.announcement.set(`Priority “${level.name}” deleted.`);
          this.toast.danger(`Priority “${level.name}” deleted`);
        },
        error: () => this.deleteError.set(`Couldn't delete “${level.name}”. Please try again.`),
      });
  }

  private focusAfterRender(elementId: string): void {
    afterNextRender(() => document.getElementById(elementId)?.focus(), {
      injector: this.injector,
    });
  }
}

function saveError(error: unknown, name: string): string {
  if (error instanceof HttpErrorResponse && error.status === 409) {
    return `Priority “${name}” already exists.`;
  }
  return "Couldn't save the priority. Please try again.";
}
