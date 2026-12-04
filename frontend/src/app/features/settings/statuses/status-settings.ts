import { HttpErrorResponse } from '@angular/common/http';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, forkJoin } from 'rxjs';
import { ModalUrlService } from '../../../shared/services/modal-url.service';
import { ToastService } from '../../../shared/services/toast.service';
import { ConfirmDialog } from '../../archive/components/confirm-dialog/confirm-dialog';
import { NameColorEditor } from '../components/name-color-editor/name-color-editor';
import { StatusesService } from '../services/statuses.service';
import { StatusesStore } from '../state/statuses.store';
import {
  STATUS_CATEGORIES,
  statusColor,
  type NameAndColor,
  type StatusCategory,
  type StatusSetting,
} from '../types/settings.types';

@Component({
  selector: 'app-status-settings',
  imports: [ConfirmDialog, NameColorEditor],
  templateUrl: './status-settings.html',
  styleUrl: './status-settings.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatusSettings {
  private readonly api = inject(StatusesService);
  private readonly statusesStore = inject(StatusesStore);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly createEditor = viewChild<NameColorEditor>('createEditor');

  protected readonly statuses = signal<StatusSetting[]>([]);
  protected readonly statusColor = statusColor;
  private readonly archivedStatuses = signal<StatusSetting[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly createOpen = signal(false);
  protected readonly createCategory = signal<StatusCategory>('todo');
  protected readonly creating = signal(false);
  protected readonly createError = signal<string | null>(null);
  protected readonly editingId = signal<number | null>(null);
  protected readonly saving = signal(false);
  protected readonly editError = signal<string | null>(null);
  protected readonly busyIds = signal<ReadonlySet<number>>(new Set());
  protected readonly deletingStatus = signal<StatusSetting | null>(null);
  protected readonly deleting = signal(false);
  protected readonly deleteError = signal<string | null>(null);
  protected readonly announcement = signal('');
  protected readonly categories = STATUS_CATEGORIES;

  constructor() {
    this.load();
    inject(ModalUrlService).bindBoolean('new-status', this.createOpen);
    // Quick task actions cache the statuses; refetch them after any edits made here.
    this.destroyRef.onDestroy(() => this.statusesStore.invalidate());
  }

  protected load(): void {
    this.loading.set(true);
    forkJoin([this.api.list(false), this.api.list(true)])
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ([statuses, archived]) => {
          this.statuses.set(statuses);
          this.archivedStatuses.set(archived);
        },
        error: () => this.loadError.set("Couldn't load your statuses."),
      });
  }

  protected takenNames(exceptId: number | null): string[] {
    return [...this.statuses(), ...this.archivedStatuses()]
      .filter((status) => status.id !== exceptId)
      .map((status) => status.name);
  }

  protected statusesForCategory(category: StatusCategory): StatusSetting[] {
    return this.statuses().filter((status) => status.category === category);
  }

  protected create(input: NameAndColor): void {
    this.creating.set(true);
    this.createError.set(null);
    this.api
      .create({ ...input, category: this.createCategory() })
      .pipe(
        finalize(() => this.creating.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (status) => {
          this.statuses.update((statuses) => [...statuses, status]);
          this.createEditor()?.reset();
          this.createOpen.set(false);
          this.announcement.set(`Status “${status.name}” created.`);
          this.toast.info(`Status “${status.name}” created`);
        },
        error: (error: unknown) => this.createError.set(saveError(error, input.name)),
      });
  }

  protected startEdit(status: StatusSetting): void {
    this.editError.set(null);
    this.editingId.set(status.id);
  }

  protected cancelEdit(status: StatusSetting): void {
    this.editingId.set(null);
    this.editError.set(null);
    this.focusAfterRender(`status-${status.id}-edit`);
  }

  protected saveEdit(status: StatusSetting, input: NameAndColor): void {
    this.saving.set(true);
    this.editError.set(null);
    this.api
      .update(status.id, { ...input, color: status.color })
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (updated) => {
          this.statuses.update((statuses) =>
            statuses.map((item) => (item.id === updated.id ? updated : item)),
          );
          this.editingId.set(null);
          this.toast.neutral(`Status “${updated.name}” saved`);
          this.focusAfterRender(`status-${status.id}-edit`);
        },
        error: (error: unknown) => this.editError.set(saveError(error, input.name)),
      });
  }

  protected setCreateCategory(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLSelectElement)) return;
    if (isStatusCategory(target.value)) this.createCategory.set(target.value);
  }

  protected setDefault(status: StatusSetting): void {
    if (status.isDefault || this.isBusy(status)) return;
    this.busyIds.update((ids) => new Set(ids).add(status.id));
    this.api
      .setDefault(status.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.statuses.update((statuses) =>
            statuses.map((item) =>
              item.category === updated.category
                ? { ...item, isDefault: item.id === updated.id }
                : item,
            ),
          );
          this.announcement.set(`“${updated.name}” is now the default status.`);
          this.toast.neutral(`“${updated.name}” is now the default status`);
          this.clearBusy(status.id);
        },
        error: () => {
          this.toast.error(`Couldn't set “${status.name}” as the default. Please try again.`);
          this.clearBusy(status.id);
        },
      });
  }

  protected deleteMessage(status: StatusSetting): string {
    const categoryLabel =
      this.categories.find((item) => item.value === status.category)?.label ?? status.category;
    const fallback = this.statuses().find(
      (item) => item.category === status.category && item.isDefault && item.id !== status.id,
    );
    const target = fallback ? ` (${fallback.name})` : '';
    return `Deleting “${status.name}” will permanently remove it. All tasks under this status will return to the default ${categoryLabel} status${target}.`;
  }

  protected askDelete(status: StatusSetting): void {
    if (this.isBusy(status) || status.isDefault) return;
    this.deleteError.set(null);
    this.deletingStatus.set(status);
  }

  protected cancelDelete(): void {
    if (this.deleting()) return;
    this.deletingStatus.set(null);
    this.deleteError.set(null);
  }

  protected confirmDelete(): void {
    const status = this.deletingStatus();
    if (!status || this.deleting() || status.isDefault) return;
    this.deleting.set(true);
    this.deleteError.set(null);
    this.api
      .delete(status.id)
      .pipe(
        finalize(() => this.deleting.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          const moved = status.taskCount ?? 0;
          this.statuses.update((items) =>
            items
              .filter((item) => item.id !== status.id)
              .map((item) =>
                item.category === status.category && item.isDefault && moved > 0
                  ? { ...item, taskCount: (item.taskCount ?? 0) + moved }
                  : item,
              ),
          );
          this.statusesStore.invalidate();
          this.deletingStatus.set(null);
          this.announcement.set(`Status “${status.name}” deleted.`);
          this.toast.danger(`Status “${status.name}” deleted`);
        },
        error: () => this.deleteError.set(`Couldn't delete “${status.name}”. Please try again.`),
      });
  }

  protected isBusy(status: StatusSetting): boolean {
    return this.busyIds().has(status.id);
  }

  private clearBusy(statusId: number): void {
    this.busyIds.update((ids) => {
      const next = new Set(ids);
      next.delete(statusId);
      return next;
    });
  }

  private focusAfterRender(elementId: string): void {
    afterNextRender(() => document.getElementById(elementId)?.focus(), { injector: this.injector });
  }
}

function isStatusCategory(value: string): value is StatusCategory {
  return value === 'todo' || value === 'in_progress' || value === 'complete';
}

function saveError(error: unknown, name: string): string {
  if (error instanceof HttpErrorResponse && error.status === 409) {
    return `Status “${name}” already exists.`;
  }
  return "Couldn't save the status. Please try again.";
}
