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
import { finalize, forkJoin } from 'rxjs';
import { ModalUrlService } from '../../../shared/services/modal-url.service';
import { ToastService } from '../../../shared/services/toast.service';
import { ConfirmDialog } from '../../archive/components/confirm-dialog/confirm-dialog';
import { TasksStore } from '../../tasks/shared/state/tasks.store';
import { NameColorEditor } from '../components/name-color-editor/name-color-editor';
import { LabelsService } from '../services/labels.service';
import type { LabelSetting, NameAndColor } from '../types/settings.types';
import {
  SortMenu,
  type SortChange,
  type SortOption,
} from '../../tasks/task-organization/components/sort-menu/sort-menu';
import type { SortDirection } from '../../tasks/task-organization/types/task-query.types';
import { moveItem, taskCountLabel } from '../utils/reorder.util';

export const LABEL_REORDER_FAILED_MESSAGE =
  "Couldn't save the new label order. It has been put back.";

const SORT_OPTIONS: readonly SortOption[] = [
  { value: 'sortOrder', label: 'Custom' },
  { value: 'name', label: 'Name' },
];

/**
 * /labels: the user's labels, in their order. Labels can be deleted after confirmation;
 * tasks that had the deleted label simply have it removed.
 */
@Component({
  selector: 'app-label-settings',
  imports: [CdkDropList, CdkDrag, CdkDragHandle, ConfirmDialog, NameColorEditor, SortMenu],
  templateUrl: './label-settings.html',
  styleUrl: '../components/settings-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LabelSettings {
  private readonly api = inject(LabelsService);
  private readonly tasksStore = inject(TasksStore);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly createEditor = viewChild<NameColorEditor>('createEditor');

  protected readonly labels = signal<LabelSetting[]>([]);
  /** Not shown here (archived items only appear on the Archive page), but names stay taken. */
  protected readonly archived = signal<LabelSetting[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);

  protected readonly createOpen = signal(false);
  protected readonly creating = signal(false);
  protected readonly createError = signal<string | null>(null);
  protected readonly editingId = signal<number | null>(null);
  protected readonly saving = signal(false);
  protected readonly editError = signal<string | null>(null);
  /** Labels with a request in flight. */
  protected readonly busyIds = signal<ReadonlySet<number>>(new Set());
  protected readonly deletingLabel = signal<LabelSetting | null>(null);
  protected readonly deleting = signal(false);
  protected readonly deleteError = signal<string | null>(null);

  /** Read out by screen readers after a move. */
  protected readonly announcement = signal('');
  protected readonly sortOptions = SORT_OPTIONS;
  protected readonly sortBy = signal('sortOrder');
  protected readonly sortDirection = signal<SortDirection>('asc');
  protected readonly customOrder = computed(() => this.sortBy() === 'sortOrder');
  protected readonly sortedLabels = computed(() => {
    const labels = [...this.labels()];
    if (this.customOrder()) return labels.sort((left, right) => left.sortOrder - right.sortOrder);
    const direction = this.sortDirection() === 'asc' ? 1 : -1;
    return labels.sort(
      (left, right) =>
        direction * left.name.localeCompare(right.name, undefined, { sensitivity: 'base' }) ||
        left.sortOrder - right.sortOrder,
    );
  });
  protected readonly reordering = signal(false);

  private readonly allNames = computed(() =>
    [...this.labels(), ...this.archived()].map((label) => ({ id: label.id, name: label.name })),
  );
  protected readonly countLabel = taskCountLabel;

  constructor() {
    this.load();
    inject(ModalUrlService).bindBoolean('new-label', this.createOpen);
  }

  protected load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    forkJoin([this.api.list(false), this.api.list(true)])
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ([active, archived]) => {
          this.labels.set(active);
          this.archived.set(archived);
        },
        error: () => this.loadError.set("Couldn't load your labels."),
      });
  }

  /** Names a label may not take: every other label's, archived ones included. */
  protected takenNames(exceptId: number | null): string[] {
    return this.allNames()
      .filter((label) => label.id !== exceptId)
      .map((label) => label.name);
  }

  protected create(input: NameAndColor): void {
    this.creating.set(true);
    this.createError.set(null);
    // Labels have no color: new ones are saved with none.
    this.api
      .create({ name: input.name, color: null })
      .pipe(
        finalize(() => this.creating.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (label) => {
          this.labels.update((labels) => [...labels, label]);
          this.createEditor()?.reset();
          this.createOpen.set(false);
          this.announcement.set(`Label “${label.name}” created.`);
          this.toast.info(`Label “${label.name}” created`);
        },
        error: (error: unknown) => this.createError.set(saveError(error, input.name)),
      });
  }

  protected startEdit(label: LabelSetting): void {
    this.editError.set(null);
    this.editingId.set(label.id);
  }

  protected cancelEdit(): void {
    const id = this.editingId();
    this.editingId.set(null);
    this.editError.set(null);
    if (id !== null) this.focusAfterRender(`label-${id}-edit`);
  }

  protected saveEdit(label: LabelSetting, input: NameAndColor): void {
    this.saving.set(true);
    this.editError.set(null);
    // Only the name is sent, so a color saved before labels lost theirs is left as it was.
    this.api
      .update(label.id, { name: input.name })
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (updated) => {
          this.labels.update((labels) =>
            labels.map((item) =>
              item.id === updated.id
                ? { ...updated, taskCount: updated.taskCount ?? item.taskCount }
                : item,
            ),
          );
          this.editingId.set(null);
          this.focusAfterRender(`label-${label.id}-edit`);
          this.toast.neutral(
            updated.name === label.name
              ? `Label “${updated.name}” saved`
              : `Label renamed to “${updated.name}”`,
          );
        },
        error: (error: unknown) => this.editError.set(saveError(error, input.name)),
      });
  }

  protected drop(event: CdkDragDrop<LabelSetting[]>): void {
    if (!this.customOrder() || this.reordering() || this.editingId() !== null) return;
    this.reorder(event.previousIndex, event.currentIndex);
  }

  protected setSort(change: SortChange): void {
    this.sortBy.set(
      SORT_OPTIONS.some((option) => option.value === change.value) ? change.value : 'sortOrder',
    );
    this.sortDirection.set(change.direction);
  }

  /** Moves a label, saves the order, and puts it back with a toast if saving fails. */
  private reorder(from: number, to: number): boolean {
    if (!this.customOrder() || this.reordering() || this.editingId() !== null) return false;
    const previous = this.labels();
    const next = moveItem(previous, from, to);
    if (!next) return false;
    this.labels.set(next.map((label, index) => ({ ...label, sortOrder: index })));
    const moved = next[to];
    this.reordering.set(true);
    this.announcement.set(`${moved.name} moved to position ${to + 1} of ${next.length}.`);
    this.api
      .reorder(next.map((label) => label.id))
      .pipe(
        finalize(() => this.reordering.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        error: () => {
          this.labels.set(previous);
          this.toast.error(LABEL_REORDER_FAILED_MESSAGE);
        },
      });
    return true;
  }

  protected isBusy(label: LabelSetting): boolean {
    return this.busyIds().has(label.id);
  }

  protected deleteMessage(label: LabelSetting): string {
    return `Deleting “${label.name}” will permanently remove it. Tasks with this label will simply have it removed.`;
  }

  protected askDelete(label: LabelSetting): void {
    if (this.isBusy(label)) return;
    this.deleteError.set(null);
    this.deletingLabel.set(label);
  }

  protected cancelDelete(): void {
    if (this.deleting()) return;
    this.deletingLabel.set(null);
    this.deleteError.set(null);
  }

  protected confirmDelete(): void {
    const label = this.deletingLabel();
    if (!label || this.deleting()) return;
    this.deleting.set(true);
    this.deleteError.set(null);
    this.api
      .delete(label.id)
      .pipe(
        finalize(() => this.deleting.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.labels.update((labels) => labels.filter((item) => item.id !== label.id));
          this.tasksStore.removeLabelFromAll(label.id);
          this.deletingLabel.set(null);
          this.announcement.set(`Label “${label.name}” deleted.`);
          this.toast.danger(`Label “${label.name}” deleted`);
        },
        error: () => this.deleteError.set(`Couldn't delete “${label.name}”. Please try again.`),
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
    return `Label “${name}” already exists.`;
  }
  return "Couldn't save the label. Please try again.";
}
