import type { DialogRef } from '@angular/cdk/dialog';
import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  type TemplateRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { OptionsDialog } from '../../../../shared/components/options-dialog/options-dialog';
import { OptionsDialogService } from '../../../../shared/components/options-dialog/options-dialog.service';
import { CLEAR_MODAL_PARAMS, ModalUrlService } from '../../../../shared/services/modal-url.service';
import { TASK_VIEW_OPTIONS, type TaskView } from '../types/task-view.types';

export type { TaskView } from '../types/task-view.types';

/**
 * The view a query parameter names on a page without a table (Home's Tasks tab); anything else,
 * or nothing, is the list.
 */
export function toTaskView(value: string | null): TaskView {
  return value === 'table' || value === 'board' || value === 'timeline' ? value : 'list';
}

let nextId = 0;

/**
 * The List | Table | Board | Timeline switch: an icon of the current view that opens a dialog of
 * views. Save sets one query parameter, so the view survives reloads and Back, and the page's
 * other parameters (filters, tab) are kept. Every view is named in the URL, List included, so
 * picking List also wins over a view the page remembered.
 */
@Component({
  selector: 'app-view-switcher',
  imports: [OptionsDialog, NgTemplateOutlet],
  template: `
    <button
      type="button"
      class="icon-trigger"
      aria-haspopup="dialog"
      [attr.aria-label]="'View: ' + currentLabel()"
      (click)="open()"
    >
      <ng-container *ngTemplateOutlet="icon; context: { $implicit: view() }" />
    </button>

    <ng-template #dialog>
      <app-options-dialog [title]="'Task view'" (saved)="save()" (cancelled)="close()">
        <fieldset class="options-section">
          <legend>Show tasks as</legend>
          <div class="views">
            @for (option of options(); track option.view) {
              <label class="view">
                <input
                  type="radio"
                  [name]="name"
                  [checked]="draft() === option.view"
                  (change)="draft.set(option.view)"
                />
                <ng-container *ngTemplateOutlet="icon; context: { $implicit: option.view }" />
                <span>{{ option.label }}</span>
              </label>
            }
          </div>
        </fieldset>
      </app-options-dialog>
    </ng-template>

    <ng-template #icon let-view>
      <svg viewBox="0 0 20 20" aria-hidden="true">
        @switch (view) {
          @case ('table') {
            <rect x="3" y="4" width="14" height="12" rx="1.5" />
            <path d="M3 8h14M3 12h14M8 4v12" />
          }
          @case ('board') {
            <rect x="3" y="4" width="4" height="12" rx="1" />
            <rect x="8" y="4" width="4" height="8" rx="1" />
            <rect x="13" y="4" width="4" height="10" rx="1" />
          }
          @case ('timeline') {
            <path d="M3 5h7M6 10h9M4 15h6" />
          }
          @default {
            <path d="M7 5h10M7 10h10M7 15h10" />
            <circle cx="3.75" cy="5" r="0.75" />
            <circle cx="3.75" cy="10" r="0.75" />
            <circle cx="3.75" cy="15" r="0.75" />
          }
        }
      </svg>
    </ng-template>
  `,
  styles: `
    :host {
      display: inline-block;
    }
    .views {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0.5rem;
    }
    .view {
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.375rem;
      padding: 0.875rem 0.5rem;
      border: 1px solid var(--divider);
      border-radius: 0.625rem;
      color: var(--ink-muted);
      font-size: var(--text-base);
      font-weight: 600;
      cursor: pointer;
      transition:
        border-color var(--duration-fast) var(--ease-out),
        background-color var(--duration-fast) var(--ease-out);
      &:hover {
        background: var(--hover-bg);
      }
      &:has(input:checked) {
        border-color: var(--theme-primary);
        background: color-mix(in srgb, var(--theme-primary) 8%, var(--theme-surface));
        color: var(--ink);
      }
      &:has(input:focus-visible) {
        outline: 2px solid var(--ink);
        outline-offset: 2px;
      }
      input {
        position: absolute;
        opacity: 0;
        pointer-events: none;
      }
      svg {
        width: 1.5rem;
        height: 1.5rem;
      }
    }
    svg {
      fill: none;
      stroke: currentColor;
      stroke-width: 1.5;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ViewSwitcher {
  readonly view = input.required<TaskView>();
  /** The query parameter that holds the view. */
  readonly param = input('view');
  /** The views this page offers, shown in the usual order. */
  readonly views = input<readonly TaskView[]>(TASK_VIEW_OPTIONS.map((option) => option.view));

  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly dialogs = inject(OptionsDialogService);
  private readonly modalUrl = inject(ModalUrlService);
  private readonly injector = inject(Injector);
  private readonly template = viewChild.required<TemplateRef<unknown>>('dialog');
  private dialogRef: DialogRef<unknown> | null = null;

  protected readonly name = `task-view-${nextId++}`;
  protected readonly draft = signal<TaskView>('list');
  protected readonly options = computed(() =>
    TASK_VIEW_OPTIONS.filter((option) => this.views().includes(option.view)),
  );
  protected readonly currentLabel = computed(
    () => TASK_VIEW_OPTIONS.find((option) => option.view === this.view())?.label ?? 'List',
  );

  constructor() {
    let urlWasOpen = false;
    effect(() => {
      const urlOpen = this.modalUrl.state()?.modal === 'view';
      untracked(() => {
        if (urlOpen && !this.dialogRef) {
          afterNextRender(
            () => {
              if (!this.dialogRef && this.modalUrl.parseCurrent()?.modal === 'view') this.open();
            },
            { injector: this.injector },
          );
        } else if (!urlOpen && urlWasOpen && this.dialogRef) {
          this.close();
        }
        urlWasOpen = urlOpen;
      });
    });
  }

  protected open(): void {
    if (this.dialogRef) return;
    this.draft.set(this.view());
    const ref = this.dialogs.open(this.template(), 'Task view');
    this.dialogRef = ref;
    this.modalUrl.open({ modal: 'view' });
    ref.closed.subscribe(() => {
      if (this.dialogRef === ref) this.dialogRef = null;
      this.modalUrl.close('view');
    });
  }

  protected save(): void {
    const view = this.draft();
    if (view !== this.view()) {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { [this.param()]: view, ...CLEAR_MODAL_PARAMS },
        queryParamsHandling: 'merge',
      });
    }
    this.close();
  }

  protected close(): void {
    this.dialogRef?.close();
    this.dialogRef = null;
  }
}
