import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { FormControl } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import type { TaskLabel } from '../../../shared/types/task.types';
import { LabelService, type Label } from '../../../task-organization/services/label.service';

/**
 * The task form's Labels row: the chosen labels as chips, then "+ Add label", which opens a
 * searchable list that can also create a label. It edits the form's `labelIds` control.
 */
@Component({
  selector: 'app-task-labels-field',
  imports: [RouterLink],
  templateUrl: './task-labels-field.html',
  styleUrl: './task-labels-field.scss',
  host: { '(document:click)': 'closeIfOutside($event)' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TaskLabelsField {
  /** The selected label ids. */
  readonly control = input.required<FormControl<number[]>>();
  /** The labels already on the task, so archived ones still show. */
  readonly taskLabels = input<readonly TaskLabel[]>([]);
  readonly disabled = input(false);

  private readonly labelsApi = inject(LabelService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly pickerWrap = viewChild<ElementRef<HTMLElement>>('pickerWrap');

  protected readonly labels = signal<Label[]>([]);
  protected readonly loadError = signal<string | null>(null);
  protected readonly open = signal(false);
  protected readonly search = signal('');
  protected readonly createError = signal<string | null>(null);
  protected readonly creating = signal(false);
  /** The control's value as a signal, so the chips follow it. */
  private readonly selectedIds = signal<readonly number[]>([]);

  protected readonly selected = computed(() => {
    const ids = new Set(this.selectedIds());
    return this.labels().filter((label) => ids.has(label.labelId));
  });
  /** Archived labels already on the task: shown greyed, and they can't be picked again. */
  protected readonly archived = computed(() => {
    const active = new Set(this.labels().map((label) => label.labelId));
    return this.taskLabels().filter((label) => label.isArchived && !active.has(label.labelId));
  });
  protected readonly filtered = computed(() => {
    const query = this.search().trim().toLocaleLowerCase();
    return this.labels().filter((label) => label.name.toLocaleLowerCase().includes(query));
  });
  protected readonly canCreate = computed(() => {
    const name = this.search().trim().toLocaleLowerCase();
    return name.length > 0 && !this.labels().some((l) => l.name.toLocaleLowerCase() === name);
  });

  constructor() {
    effect((onCleanup) => {
      const control = this.control();
      this.selectedIds.set(control.value);
      const subscription = control.valueChanges.subscribe((ids) => this.selectedIds.set(ids));
      onCleanup(() => subscription.unsubscribe());
    });
    this.load();
  }

  /** Closes the list; true when it was open, so the form's Escape knows it was handled. */
  close(): boolean {
    if (!this.open()) return false;
    this.open.set(false);
    this.search.set('');
    return true;
  }

  protected load(): void {
    this.loadError.set(null);
    this.labelsApi
      .list()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (labels) => this.labels.set(labels),
        error: () => this.loadError.set('Could not load labels. Please try again.'),
      });
  }

  protected isSelected(labelId: number): boolean {
    return this.selectedIds().includes(labelId);
  }

  protected toggle(labelId: number, event: Event): void {
    const target = event.target;
    if (target instanceof HTMLInputElement) this.setSelected(labelId, target.checked);
  }

  protected remove(labelId: number): void {
    this.setSelected(labelId, false);
  }

  protected onSearch(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    this.search.set(target.value);
    this.createError.set(null);
  }

  protected togglePicker(): void {
    if (this.close()) return;
    this.open.set(true);
    this.createError.set(null);
  }

  protected create(): void {
    const name = this.search().trim();
    if (!name || !this.canCreate() || this.creating()) return;
    this.creating.set(true);
    this.createError.set(null);
    this.labelsApi
      .create({ name, color: null })
      .pipe(
        finalize(() => this.creating.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (label) => {
          this.labels.update((labels) =>
            labels.some((existing) => existing.labelId === label.labelId)
              ? labels
              : [...labels, label],
          );
          this.setSelected(label.labelId, true);
          this.search.set('');
        },
        error: () => this.createError.set('Could not create label. Please try again.'),
      });
  }

  protected closeIfOutside(event: Event): void {
    const wrap = this.pickerWrap()?.nativeElement;
    const target = event.target;
    if (this.open() && wrap && target instanceof Node && !wrap.contains(target)) this.close();
  }

  private setSelected(labelId: number, checked: boolean): void {
    if (this.disabled()) return;
    const control = this.control();
    const selected = new Set(control.value);
    if (checked) selected.add(labelId);
    else selected.delete(labelId);
    control.setValue([...selected]);
    control.markAsDirty();
  }
}
