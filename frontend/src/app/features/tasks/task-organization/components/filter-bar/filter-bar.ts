import type { DialogRef } from '@angular/cdk/dialog';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  type TemplateRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import type {
  PriorityLevel,
  StatusCategory,
  StatusSetting,
} from '../../../../settings/types/settings.types';
import { STATUS_CATEGORIES, statusCategoryColor } from '../../../../settings/types/settings.types';
import { StatusesService } from '../../../../settings/services/statuses.service';
import { OptionsDialog } from '../../../../../shared/components/options-dialog/options-dialog';
import { OptionsDialogService } from '../../../../../shared/components/options-dialog/options-dialog.service';
import { ModalUrlService } from '../../../../../shared/services/modal-url.service';
import type { Project } from '../../../../projects/shared/types/project.types';
import { DatePicker } from '../../../task-scheduling/components/date-picker/date-picker';
import type { Label } from '../../services/label.service';
import { DEFAULT_TASK_QUERY, type DuePreset, type TaskQuery } from '../../types/task-query.types';
import { activeFilterCount, hasInvalidRange } from '../../utils/task-query-params.util';

/** The query fields this dialog edits; sort is left alone. */
type FilterFields = Pick<
  TaskQuery,
  | 'projectId'
  | 'projectIds'
  | 'priorities'
  | 'labelIds'
  | 'labelMatch'
  | 'statusIds'
  | 'due'
  | 'dueFrom'
  | 'dueTo'
  | 'recurring'
  | 'status'
>;

function filterFields(query: TaskQuery): FilterFields {
  const {
    projectId,
    projectIds,
    priorities,
    labelIds,
    labelMatch,
    statusIds,
    due,
    dueFrom,
    dueTo,
    recurring,
    status,
  } = query;
  return {
    projectId,
    projectIds,
    priorities,
    labelIds,
    labelMatch,
    statusIds,
    due,
    dueFrom,
    dueTo,
    recurring,
    status,
  };
}

export const DUE_OPTIONS: readonly { value: DuePreset | null; label: string }[] = [
  { value: null, label: 'Any Date' },
  { value: 'today', label: 'Today' },
  { value: 'tomorrow', label: 'Tomorrow' },
  { value: 'this-week', label: 'This week' },
  { value: 'this-month', label: 'This month' },
  { value: 'this-year', label: 'This year' },
  { value: 'custom', label: 'Custom date' },
];
const START_DATE_OPTIONS = [
  { value: false, label: 'Any Date' },
  { value: true, label: 'Custom date' },
] as const;
const REPEAT_OPTIONS: readonly { value: boolean | null; label: string }[] = [
  { value: null, label: 'Any' },
  { value: true, label: 'Repeating' },
  { value: false, label: 'One-time' },
];
const MAX_STATUS_FILTER_SELECTIONS = 50;
/**
 * The task filters: a filter icon (with a count of filters in effect) that opens a dialog of
 * every filter. The dialog edits a draft; Save reports it, and Cancel, Escape or a click outside
 * leaves the filters as they were. TaskQueryStore applies what is reported.
 */
@Component({
  selector: 'app-task-filter-bar',
  templateUrl: './filter-bar.html',
  imports: [DatePicker, OptionsDialog],
  styleUrl: './filter-bar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TaskFilterBar {
  readonly query = input.required<TaskQuery>();
  readonly levels = input<readonly PriorityLevel[]>([]);
  readonly labels = input<readonly Label[]>([]);
  readonly projects = input<readonly Project[]>([]);
  readonly changed = output<Partial<TaskQuery>>();
  readonly cleared = output<void>();

  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly statusesApi = inject(StatusesService);
  private readonly dialogs = inject(OptionsDialogService);
  private readonly modalUrl = inject(ModalUrlService);
  private readonly template = viewChild.required<TemplateRef<unknown>>('dialog');
  private readonly customStartDate = viewChild('customStartDate', { read: DatePicker });
  private readonly customEndDate = viewChild('customEndDate', { read: DatePicker });
  private dialogRef: DialogRef<unknown> | null = null;

  protected readonly dueOptions = DUE_OPTIONS;
  protected readonly startDateOptions = START_DATE_OPTIONS;
  protected readonly repeatOptions = REPEAT_OPTIONS;
  protected readonly statusCategories = STATUS_CATEGORIES;

  /** The filters being edited in the dialog. */
  protected readonly draft = signal<TaskQuery>(DEFAULT_TASK_QUERY);
  protected readonly startDateCustom = signal(false);
  protected readonly endDateCustom = signal(false);
  protected readonly statuses = signal<StatusSetting[]>([]);
  protected readonly statusesError = signal(false);
  protected readonly statusesLoading = signal(false);
  protected readonly statusesLoaded = signal(false);
  protected readonly statusSelectionLimit = MAX_STATUS_FILTER_SELECTIONS;
  protected readonly count = computed(() => activeFilterCount(this.query()));
  protected readonly draftCount = computed(() => activeFilterCount(this.draft()));
  protected readonly invalidRange = computed(() => hasInvalidRange(this.draft()));
  protected readonly buttonLabel = computed(() => {
    const count = this.count();
    return count === 0 ? 'Filter tasks' : `Filter tasks, ${count} applied`;
  });
  protected readonly announcement = computed(() => {
    const count = this.count();
    if (count === 0) return 'No filters applied';
    return `${count} ${count === 1 ? 'filter' : 'filters'} applied`;
  });

  constructor() {
    let urlWasOpen = false;
    effect(() => {
      const urlOpen = this.modalUrl.state()?.modal === 'filter';
      untracked(() => {
        if (urlOpen && !this.dialogRef) {
          afterNextRender(
            () => {
              if (!this.dialogRef && this.modalUrl.parseCurrent()?.modal === 'filter') this.open();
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
    const query = this.query();
    const hasCustomStart = !!query.dueFrom;
    const canFilterProjects = this.projects().length > 0;
    this.draft.set({
      ...query,
      // When the project picker is shown, edit one list of projects; save() turns a single pick
      // into projectId. On a single project's page, keep its projectId scope untouched.
      projectId: canFilterProjects ? null : query.projectId,
      projectIds: canFilterProjects
        ? query.projectId !== null
          ? [query.projectId]
          : query.projectIds
        : [],
      ...(hasCustomStart && query.due !== 'custom' ? { due: 'custom', dueTo: null } : {}),
    });
    this.startDateCustom.set(hasCustomStart);
    this.endDateCustom.set(hasCustomStart || (query.due === 'custom' && !!query.dueTo));
    const ref = this.dialogs.open(this.template(), 'Filter tasks');
    this.dialogRef = ref;
    this.modalUrl.open({ modal: 'filter' });
    ref.closed.subscribe(() => {
      if (this.dialogRef === ref) this.dialogRef = null;
      this.modalUrl.close('filter');
    });
    if (!this.statusesLoaded() && !this.statusesLoading()) this.loadStatuses();
  }

  /** Applies the draft: every filter field at once, or a plain clear when none is left. */
  protected save(): void {
    if (this.invalidRange()) return;
    const currentDraft = this.draft();
    const canFilterProjects = this.projects().length > 0;
    const picked = currentDraft.projectIds;
    const draft = {
      ...(currentDraft.due === 'custom' && !currentDraft.dueFrom && !currentDraft.dueTo
        ? { ...currentDraft, due: null }
        : currentDraft),
      // One project opens that project; several filter across them.
      projectId: canFilterProjects
        ? picked.length === 1
          ? picked[0]
          : null
        : this.query().projectId,
      projectIds: canFilterProjects && picked.length > 1 ? picked : [],
    };
    if (JSON.stringify(filterFields(draft)) !== JSON.stringify(filterFields(this.query()))) {
      if (activeFilterCount(draft) === 0 && (!canFilterProjects || draft.projectId === null)) {
        this.cleared.emit();
      } else {
        this.changed.emit(filterFields(draft));
      }
    }
    this.close();
  }

  protected close(): void {
    this.dialogRef?.close();
    this.dialogRef = null;
  }

  /** Clears every filter in the draft; Save applies it. */
  protected clearDraft(): void {
    const projectId = this.projects().length > 0 ? null : this.query().projectId;
    this.draft.update((draft) => ({ ...draft, ...filterFields(DEFAULT_TASK_QUERY), projectId }));
    this.startDateCustom.set(false);
    this.endDateCustom.set(false);
  }

  /** A status without its own color gets its category's. */
  protected readonly categoryColor = statusCategoryColor;

  protected statusesFor(category: StatusCategory): StatusSetting[] {
    return this.statuses()
      .filter((status) => status.category === category)
      .sort((left, right) => left.sortOrder - right.sortOrder || left.id - right.id);
  }

  protected loadStatuses(): void {
    if (this.statusesLoading()) return;
    this.statusesError.set(false);
    this.statusesLoading.set(true);
    this.statusesApi
      .list()
      .pipe(
        finalize(() => this.statusesLoading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (statuses) => {
          this.statuses.set(statuses);
          this.statusesLoaded.set(true);
        },
        error: () => this.statusesError.set(true),
      });
  }

  private edit(changes: Partial<TaskQuery>): void {
    this.draft.update((draft) => ({ ...draft, ...changes }));
  }

  protected isPriority(level: PriorityLevel): boolean {
    return this.draft().priorities.includes(level.name.toLowerCase());
  }

  protected togglePriority(level: PriorityLevel): void {
    const name = level.name.toLowerCase();
    const current = this.draft().priorities;
    this.edit({
      priorities: current.includes(name) ? current.filter((p) => p !== name) : [...current, name],
    });
  }

  protected toggleLabel(labelId: number): void {
    const current = this.draft().labelIds;
    this.edit({
      labelIds: current.includes(labelId)
        ? current.filter((id) => id !== labelId)
        : [...current, labelId],
    });
  }

  protected setLabelMatch(labelMatch: 'any' | 'all'): void {
    this.edit({ labelMatch });
  }

  protected setEndDate(due: DuePreset | null): void {
    if (due === 'custom') {
      this.endDateCustom.set(true);
      this.edit({
        due: this.draft().dueFrom ? 'custom' : null,
        dueTo: this.draft().due === 'custom' ? this.draft().dueTo : null,
      });
      afterNextRender(() => this.customEndDate()?.focus(), { injector: this.injector });
      return;
    }
    this.endDateCustom.set(false);
    this.edit({
      due: due === null && this.draft().dueFrom ? 'custom' : due,
      dueTo: null,
      ...(!this.isDateRange(due) && due !== null ? { dueFrom: null } : {}),
    });
  }

  protected setStartDateMode(custom: boolean): void {
    this.startDateCustom.set(custom);
    if (custom) {
      this.endDateCustom.set(true);
      if (this.draft().due !== 'custom') this.edit({ due: 'custom', dueTo: null });
      afterNextRender(() => this.customStartDate()?.focus(), { injector: this.injector });
      return;
    }
    const draft = this.draft();
    this.endDateCustom.set(!!draft.dueTo);
    this.edit({
      dueFrom: null,
      ...(draft.due === 'custom' && !draft.dueTo ? { due: null } : {}),
    });
  }

  protected setStartDate(value: string): void {
    const due = this.draft().due;
    this.edit({
      due: value && !this.isDateRange(due) ? 'custom' : due,
      dueFrom: value || null,
      ...(due === 'custom' && !value && !this.draft().dueTo ? { due: null } : {}),
    });
  }

  protected setRange(value: string): void {
    this.edit({
      due: value ? 'custom' : this.draft().dueFrom ? 'custom' : null,
      dueTo: value || null,
    });
    this.endDateCustom.set(!!value);
  }

  protected setRecurring(recurring: boolean | null): void {
    this.edit({ recurring });
  }

  private isDateRange(due: DuePreset | null): boolean {
    return (
      due === 'custom' ||
      due === 'today' ||
      due === 'tomorrow' ||
      due === 'next7' ||
      due === 'this-week' ||
      due === 'this-month' ||
      due === 'next-month' ||
      due === 'this-year'
    );
  }

  /** Picks or unpicks a project; null (All projects) clears the pick. */
  protected toggleProject(projectId: number | null): void {
    if (projectId === null) {
      this.edit({ projectId: null, projectIds: [] });
      return;
    }
    const current = this.draft().projectIds;
    this.edit({
      projectId: null,
      projectIds: current.includes(projectId)
        ? current.filter((id) => id !== projectId)
        : [...current, projectId],
    });
  }

  protected isProject(projectId: number): boolean {
    return this.draft().projectIds.includes(projectId);
  }

  protected isStatusSelected(statusId: number): boolean {
    return this.draft().statusIds.includes(statusId);
  }

  protected canSelectStatus(statusId: number): boolean {
    return (
      this.isStatusSelected(statusId) ||
      this.draft().statusIds.length < MAX_STATUS_FILTER_SELECTIONS
    );
  }

  protected toggleStatus(statusId: number): void {
    const current = this.draft().statusIds;
    this.edit({
      status: 'all',
      statusIds: current.includes(statusId)
        ? current.filter((id) => id !== statusId)
        : [...current, statusId],
    });
  }
}
