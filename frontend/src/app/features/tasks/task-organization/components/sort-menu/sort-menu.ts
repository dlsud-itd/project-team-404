import type { DialogRef } from '@angular/cdk/dialog';
import {
  ChangeDetectionStrategy,
  Component,
  type TemplateRef,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { OptionsDialog } from '../../../../../shared/components/options-dialog/options-dialog';
import { OptionsDialogService } from '../../../../../shared/components/options-dialog/options-dialog.service';
import type { SortDirection } from '../../types/task-query.types';

export interface SortOption {
  /** The first option is the list's natural order, which has no direction. */
  value: string;
  label: string;
}

export interface SortChange {
  value: string;
  direction: SortDirection;
}

let nextId = 0;

/**
 * A sort icon that opens a dialog: pick a field and a direction, then Save. Cancel, Escape or a
 * click outside leaves the sort as it was.
 */
@Component({
  selector: 'app-sort-menu',
  imports: [OptionsDialog],
  templateUrl: './sort-menu.html',
  styleUrl: './sort-menu.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SortMenu {
  readonly options = input.required<readonly SortOption[]>();
  readonly value = input.required<string>();
  readonly direction = input<SortDirection>('asc');
  /** Names the button and the dialog, e.g. "Sort tasks". */
  readonly label = input('Sort');
  /** Whether the options have an ascending / descending order to pick. */
  readonly directional = input(true);
  /** A small, borderless button, for tight spots such as the sidebar. */
  readonly compact = input(false);
  readonly changed = output<SortChange>();

  private readonly dialogs = inject(OptionsDialogService);
  private readonly template = viewChild.required<TemplateRef<unknown>>('dialog');
  private dialogRef: DialogRef<unknown> | null = null;

  protected readonly name = `sort-${nextId++}`;
  protected readonly draftValue = signal('');
  protected readonly draftDirection = signal<SortDirection>('asc');

  protected readonly current = computed(
    () => this.options().find((option) => option.value === this.value()) ?? this.options()[0],
  );
  /** Something other than the natural order is in effect. */
  protected readonly active = computed(() => this.current() !== this.options()[0]);
  protected readonly buttonTitle = computed(() =>
    this.active() ? `${this.label()}: ${this.current().label}` : this.label(),
  );
  /** The natural order has no direction to pick. */
  protected readonly draftHasDirection = computed(
    () => this.directional() && this.draftValue() !== this.options()[0]?.value,
  );

  protected open(): void {
    this.draftValue.set(this.current().value);
    this.draftDirection.set(this.direction());
    this.dialogRef = this.dialogs.open(this.template(), this.label());
  }

  protected save(): void {
    const value = this.draftValue();
    const direction = this.draftDirection();
    if (value !== this.current().value || (this.directional() && direction !== this.direction())) {
      this.changed.emit({ value, direction });
    }
    this.close();
  }

  protected close(): void {
    this.dialogRef?.close();
    this.dialogRef = null;
  }
}
