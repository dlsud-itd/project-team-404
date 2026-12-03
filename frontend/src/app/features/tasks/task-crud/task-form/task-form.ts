import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
  type OnInit,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize, map, of, switchMap, tap } from 'rxjs';
import { ProjectService } from '../../../projects/project-crud/services/project.service';
import { ProjectsStore } from '../../../projects/shared/state/projects.store';
import { TasksStore } from '../../shared/state/tasks.store';
import { PrioritiesStore } from '../../../settings/state/priorities.store';
import {
  TASK_TITLE_MAX_LENGTH,
  type CreateTaskRequest,
  type Task,
  type TaskChanges,
  type TaskField,
} from '../../shared/types/task.types';
import { DatePicker } from '../../task-scheduling/components/date-picker/date-picker';
import { RecurrencePicker } from '../../task-scheduling/components/recurrence-picker/recurrence-picker';
import {
  DEFAULT_TASK_RECURRENCE,
  type RecurrenceEnds,
} from '../../task-scheduling/types/task-scheduling.types';
import { endAfterStartValidator } from '../../task-scheduling/validators/end-after-start.validator';
import { recurrenceRuleValidator } from '../../task-scheduling/validators/recurrence-rule.validator';
import { StreakDetail } from '../../task-streaks/components/streak-detail/streak-detail';
import { TaskStreaksService } from '../../task-streaks/services/task-streaks.service';
import { mapTaskError } from '../mappers/task-error.mapper';
import { TaskService } from '../services/task.service';
import { taskTitleValidator } from '../validators/task-title.validator';
import { ArchiveAction } from '../../../archive/components/archive-action/archive-action';
import { ConfirmDialog } from '../../../archive/components/confirm-dialog/confirm-dialog';
import { CreatedUpdatedTimestamps } from '../../../../shared/components/created-updated-timestamps/created-updated-timestamps';
import {
  type ArchiveHooks,
  ArchiveUndoService,
} from '../../../archive/services/archive-undo.service';
import { StatusesService } from '../../../settings/services/statuses.service';
import {
  ChoiceMenu,
  type ChoiceOption,
} from '../../task-organization/components/choice-menu/choice-menu';
import { LabelService, type Label } from '../../task-organization/services/label.service';
import {
  STATUS_CATEGORIES,
  type StatusCategory,
  type StatusSetting,
} from '../../../settings/types/settings.types';

export type TaskFormMode = 'create' | 'edit';

type LoadState = 'loading' | 'ready' | 'not-found' | 'error';

function dateKey(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

@Component({
  selector: 'app-task-form',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    DatePicker,
    RecurrencePicker,
    ChoiceMenu,
    StreakDetail,
    ArchiveAction,
    ConfirmDialog,
    CreatedUpdatedTimestamps,
  ],
  templateUrl: './task-form.html',
  styleUrl: './task-form.scss',
  host: {
    '[class.in-dialog]': 'dialog',
    '(document:keydown.escape)': 'handleEscape()',
    '(document:click)': 'closeLabelPickerIfOutside($event)',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TaskForm implements OnInit {
  /** The popup was cancelled. */
  readonly closed = output<void>();
  /** The popup saved a new task. */
  readonly created = output<Task>();
  /** The edit form saved a task. */
  readonly updated = output<Task>();
  /** The task to edit when this form is used in a modal. */
  readonly editTaskId = input<number | null>(null);

  private readonly tasks = inject(TaskService);
  private readonly tasksStore = inject(TasksStore);
  private readonly labelsApi = inject(LabelService);
  private readonly projects = inject(ProjectService);
  private readonly projectsStore = inject(ProjectsStore);
  private readonly prioritiesStore = inject(PrioritiesStore);
  private readonly statusesApi = inject(StatusesService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute).snapshot;
  private readonly archiveUndo = inject(ArchiveUndoService);
  private readonly streaks = inject(TaskStreaksService);
  private readonly labelPickerWrap = viewChild<ElementRef<HTMLElement>>('labelPickerWrap');

  /** What the new-task popup asked for; null on the edit page. */
  private readonly popup = this.tasksStore.creating();
  protected dialog = false;

  /** The route or modal can select edit mode. */
  protected mode: TaskFormMode = 'create';
  /** New tasks go here unless the user picks another; 0 until the Inbox is known. */
  protected projectId = 0;
  private taskId = 0;
  protected listUrl = '/projects';

  protected readonly titleMax = TASK_TITLE_MAX_LENGTH;
  protected readonly today = dateKey(new Date());
  /** The user's levels in their order, plus the edited task's level if it is no longer among them. */
  protected readonly priorities = computed(() => {
    const options = this.prioritiesStore
      .levels()
      .map((level) => ({ priorityId: level.id, label: level.name }));
    const current = this.task()?.priorityId;
    if (current !== undefined && !options.some((option) => option.priorityId === current)) {
      options.push({ priorityId: current, label: this.prioritiesStore.nameOf(current) });
    }
    return options;
  });
  protected readonly projectChoices = computed<ChoiceOption[]>(() =>
    this.projectOptions().map((project) => ({
      value: String(project.projectId),
      label: project.name,
    })),
  );
  protected readonly statusChoices = computed<ChoiceOption[]>(() => [
    { value: '', label: 'Use default status' },
    ...this.statusCategories.flatMap((category) =>
      this.statusesForCategory(category.value).map((status) => ({
        value: String(status.id),
        label: status.name,
        group: category.label,
      })),
    ),
  ]);

  /** The task being edited, as last saved. */
  protected readonly task = computed(() =>
    this.mode === 'edit' ? (this.tasksStore.byId(this.taskId) ?? null) : null,
  );
  protected readonly loadState = signal<LoadState>('ready');
  /** Archived tasks are read-only until they are restored. */
  protected readonly archived = computed(() => this.task()?.isArchived ?? false);
  /** Archived labels already on the task: shown greyed, and they can't be picked again. */
  protected readonly archivedLabels = computed(() => {
    const active = new Set(this.labels().map((label) => label.labelId));
    return (this.task()?.labels ?? []).filter(
      (label) => label.isArchived && !active.has(label.labelId),
    );
  });
  protected readonly priorityChoices = computed<ChoiceOption[]>(() =>
    this.priorities().map((priority) => ({
      value: String(priority.priorityId),
      label: priority.label,
    })),
  );
  protected readonly restoring = signal(false);

  /** Archiving from the form closes it; the Undo toast brings the task back. */
  protected readonly archiveHooks = (taskId: number): ArchiveHooks => ({
    apply: () => {
      this.tasksStore.patch(taskId, { isArchived: true });
      this.leave();
    },
    rollback: () => this.tasksStore.patch(taskId, { isArchived: false }),
  });

  /** Active projects, plus the URL's and the task's project if they are not among them. */
  protected readonly projectOptions = computed(() => {
    const options = this.projectsStore
      .active()
      .map((p) => ({ projectId: p.projectId, name: p.name }));
    for (const id of new Set([this.projectId, this.task()?.projectId])) {
      if (id && !options.some((o) => o.projectId === id)) {
        options.push({ projectId: id, name: this.projectsStore.byId(id)?.name ?? 'This project' });
      }
    }
    return options;
  });

  /** Set by the first Save with errors; from then on empty required fields say so. */
  private triedSubmit = false;
  protected readonly submitting = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly saved = signal<string | null>(null);
  protected readonly serverErrors = signal<Partial<Record<TaskField, string>>>({});
  protected readonly labels = signal<Label[]>([]);
  protected readonly labelsError = signal<string | null>(null);
  protected readonly labelPickerOpen = signal(false);
  protected readonly labelSearch = signal('');
  protected readonly labelCreateError = signal<string | null>(null);
  protected readonly creatingLabel = signal(false);
  protected readonly filteredLabels = computed(() => {
    const query = this.labelSearch().trim().toLocaleLowerCase();
    return this.labels().filter((label) => label.name.toLocaleLowerCase().includes(query));
  });
  protected readonly canCreateLabel = computed(() => {
    const name = this.labelSearch().trim();
    return (
      name.length > 0 &&
      !this.labels().some((label) => label.name.toLocaleLowerCase() === name.toLocaleLowerCase())
    );
  });
  protected readonly statusCategories = STATUS_CATEGORIES;
  protected readonly statuses = signal<StatusSetting[]>([]);
  protected readonly statusesError = signal<string | null>(null);
  protected readonly statusesLoading = signal(false);
  private statusesLoaded = false;
  protected readonly pendingStreakLoss = signal<number | null>(null);
  private readonly loadingStreakWarning = signal(false);
  private recurrenceChangeConfirmed = false;

  protected readonly form = inject(FormBuilder).nonNullable.group(
    {
      title: ['', taskTitleValidator],
      description: [''],
      priorityId: [this.prioritiesStore.defaultLevel().id],
      projectId: [this.projectId],
      statusId: [null as number | null],
      labelIds: [[] as number[]],
      scheduledDate: [this.today],
      dueDate: [''],
      recurrence: [DEFAULT_TASK_RECURRENCE],
      /** Weekdays for weekly repeats or 1st, 15th, and last day for monthly repeats. */
      recurrenceDays: [[] as number[]],
      recurrenceInterval: [1],
      recurrenceIntervalCustom: [false],
      recurrenceEnds: ['never' as RecurrenceEnds],
      /** YYYY-MM-DD; only used when recurrenceEnds is 'date'. */
      recurrenceEndDate: [''],
    },
    {
      validators: [
        endAfterStartValidator,
        recurrenceRuleValidator,
        (group) => {
          const startDate: unknown = group.get('scheduledDate')?.value;
          const startDateChanged = this.mode === 'create' || group.get('scheduledDate')?.dirty;
          if (!startDateChanged) return null;
          if (typeof startDate !== 'string' || !startDate) {
            return { startDateRequired: true };
          }
          return startDate < this.today ? { startDateInPast: true } : null;
        },
      ],
    },
  );
  private lastRecurrence = DEFAULT_TASK_RECURRENCE;

  constructor() {
    // An archived task can be read but not edited.
    effect(() => {
      if (this.archived()) this.form.disable({ emitEvent: false });
      else if (this.form.disabled) this.form.enable({ emitEvent: false });
    });
    // A task opened without a project goes to the default project from Settings; that falls back
    // to the Inbox when none is chosen, or the chosen one is archived or gone.
    effect(() => {
      const fallback = this.projectsStore.defaultProject();
      const project = this.form.controls.projectId;
      if (fallback && !project.value) project.setValue(fallback.projectId);
    });
    // The user's levels may load after the form opens; new tasks follow their default until picked.
    effect(() => {
      const fallback = this.prioritiesStore.defaultLevel().id;
      const priority = this.form.controls.priorityId;
      if (this.mode === 'create' && priority.pristine) priority.setValue(fallback);
    });
  }

  ngOnInit(): void {
    const modalTaskId = this.editTaskId();
    this.dialog = this.popup !== null || modalTaskId !== null;
    this.mode = modalTaskId !== null || this.route.data['mode'] === 'edit' ? 'edit' : 'create';
    this.projectId = this.popup
      ? (this.popup.projectId ?? 0)
      : Number(this.route.paramMap.get('projectId')) || 0;
    this.taskId = modalTaskId ?? Number(this.route.paramMap.get('taskId'));
    this.listUrl = `/projects/${this.route.paramMap.get('projectId')}/tasks`;
    this.form.controls.projectId.setValue(this.projectId);
    if (this.popup?.dueDate) this.form.controls.dueDate.setValue(this.popup.dueDate);
    if (this.popup?.scheduledDate) {
      this.form.controls.scheduledDate.setValue(this.popup.scheduledDate);
    }
    this.loadState.set(this.mode === 'edit' ? 'loading' : 'ready');

    if (!this.dialog && !this.validId(this.projectId)) {
      this.loadState.set('not-found');
      return;
    }
    if (!this.projectsStore.loaded()) {
      // Only fills the project picker; the form still works without it.
      this.projects
        .refresh()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({ error: () => {} });
    }
    this.loadLabels();
    if (this.mode === 'edit') this.load();
  }

  protected loadStatuses(): void {
    if (this.statusesLoaded || this.statusesLoading()) return;
    this.statusesLoading.set(true);
    this.statusesError.set(null);
    this.statusesApi
      .list(false)
      .pipe(
        finalize(() => this.statusesLoading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (statuses) => {
          this.statusesLoaded = true;
          this.statuses.set(statuses);
        },
        error: () => this.statusesError.set('Could not load statuses. Please try again.'),
      });
  }

  protected statusesForCategory(category: StatusCategory): StatusSetting[] {
    return this.statuses().filter((status) => status.category === category);
  }

  protected loadLabels(): void {
    this.labelsError.set(null);
    this.labelsApi
      .list()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (labels) => this.labels.set(labels),
        error: () => this.labelsError.set('Could not load labels. Please try again.'),
      });
  }

  protected load(): void {
    if (!this.validId(this.taskId)) {
      this.loadState.set('not-found');
      return;
    }
    this.loadState.set('loading');
    this.tasks
      .get(this.taskId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (task) => {
          this.fill(task);
          this.loadState.set('ready');
        },
        error: (error: unknown) =>
          this.loadState.set(mapTaskError(error).notFound ? 'not-found' : 'error'),
      });
  }

  /** Restores the archived task in place so it can be edited again. */
  protected restore(): void {
    const task = this.task();
    if (!task || this.restoring()) return;
    this.restoring.set(true);
    this.archiveUndo.restore(
      { kind: 'task', id: task.taskId, name: task.title },
      {
        announce: true,
        apply: () => this.tasksStore.patch(task.taskId, { isArchived: false }),
        rollback: () => this.tasksStore.patch(task.taskId, { isArchived: true }),
        done: () => this.restoring.set(false),
        failed: () => this.restoring.set(false),
      },
    );
  }

  /** In edit mode, Save stays off until something actually changed. */
  protected canSave(): boolean {
    if (
      this.submitting() ||
      this.archived() ||
      this.form.hasError('startDateRequired') ||
      this.form.hasError('startDateInPast') ||
      this.form.hasError('recurrenceIntervalInvalid')
    ) {
      return false;
    }
    if (this.mode === 'create') return true;
    const { details, schedule } = this.changes();
    return (
      Object.keys(details).length > 0 || Object.keys(schedule).length > 0 || this.labelsChanged()
    );
  }

  protected submit(): void {
    if (this.submitting() || this.archived()) return;
    this.formError.set(null);
    this.saved.set(null);
    this.serverErrors.set({});

    if (this.form.invalid) {
      this.triedSubmit = true;
      this.form.markAllAsTouched();
      return;
    }
    if (this.mode === 'create') this.create();
    else if (
      this.task()?.recurrence !== 'none' &&
      this.recurrenceRuleChanged() &&
      !this.recurrenceChangeConfirmed
    ) {
      this.loadStreakWarning();
    } else this.update();
  }

  protected recurrenceWarning(): string {
    const streak = this.pendingStreakLoss() ?? 0;
    const recurrence = this.task()?.recurrence;
    const period =
      recurrence === 'daily'
        ? streak === 1
          ? 'day'
          : 'days'
        : recurrence === 'weekly'
          ? streak === 1
            ? 'week'
            : 'weeks'
          : streak === 1
            ? 'month'
            : 'months';
    return `Changing this repeat rule will reset your current streak of ${streak} ${period}. Continue?`;
  }

  protected confirmRecurrenceChange(): void {
    if (this.pendingStreakLoss() === null) return;
    this.pendingStreakLoss.set(null);
    this.recurrenceChangeConfirmed = true;
    this.update();
  }

  protected cancelRecurrenceChange(): void {
    this.pendingStreakLoss.set(null);
    this.recurrenceChangeConfirmed = false;
  }

  protected cancel(): void {
    if (this.submitting()) return;
    this.leave();
  }

  private leave(): void {
    if (this.dialog) this.closed.emit();
    else void this.router.navigateByUrl(this.listUrl);
  }

  protected clearServerError(field: TaskField): void {
    if (this.serverErrors()[field]) {
      this.serverErrors.update((errors) => ({ ...errors, [field]: undefined }));
    }
  }

  protected recurrenceEdited(): void {
    const recurrence = this.form.controls.recurrence.value;
    const scheduledDate = this.form.controls.scheduledDate;
    const dueDate = this.form.controls.dueDate;
    const changed = recurrence !== this.lastRecurrence;

    if (recurrence !== 'none' && changed) {
      const startDate = scheduledDate.value || dueDate.value || this.today;
      if (!scheduledDate.value) scheduledDate.setValue(startDate);
      dueDate.setValue('');
      const [year, month, day] = startDate.split('-').map(Number);
      const localStart = new Date(year, month - 1, day);
      this.form.controls.recurrenceDays.setValue(
        recurrence === 'weekly'
          ? [localStart.getDay()]
          : recurrence === 'monthly'
            ? [day <= 1 ? 1 : day <= 15 ? 15 : 32]
            : [],
      );
    } else if (changed) {
      this.form.controls.recurrenceDays.setValue([]);
    }
    if (recurrence !== 'monthly') {
      this.form.controls.recurrenceInterval.setValue(1);
      this.form.controls.recurrenceIntervalCustom.setValue(false);
    }
    this.lastRecurrence = recurrence;
    this.clearServerError('recurrence');
  }

  protected endDateMin(): string {
    if (this.mode !== 'create') return this.form.controls.scheduledDate.value || '';
    return this.form.controls.scheduledDate.value > this.today
      ? this.form.controls.scheduledDate.value
      : this.today;
  }

  protected toggleLabel(labelId: number, event: Event): void {
    if (this.archived()) return;
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    this.setLabelSelected(labelId, target.checked);
  }

  protected selectedLabels(): Label[] {
    const selected = new Set(this.form.controls.labelIds.value);
    return this.labels().filter((label) => selected.has(label.labelId));
  }

  protected isLabelSelected(labelId: number): boolean {
    return this.form.controls.labelIds.value.includes(labelId);
  }

  protected removeLabel(labelId: number): void {
    this.setLabelSelected(labelId, false);
  }

  protected searchLabels(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    this.labelSearch.set(target.value);
    this.labelCreateError.set(null);
  }

  protected toggleLabelPicker(): void {
    const opening = !this.labelPickerOpen();
    this.labelPickerOpen.set(opening);
    this.labelCreateError.set(null);
    if (!opening) this.labelSearch.set('');
  }

  protected createLabel(): void {
    const name = this.labelSearch().trim();
    if (!name || !this.canCreateLabel() || this.creatingLabel()) return;
    this.creatingLabel.set(true);
    this.labelCreateError.set(null);
    this.labelsApi
      .create({ name, color: null })
      .pipe(
        finalize(() => this.creatingLabel.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (label) => {
          this.labels.update((labels) =>
            labels.some((existing) => existing.labelId === label.labelId)
              ? labels
              : [...labels, label],
          );
          this.setLabelSelected(label.labelId, true);
          this.labelSearch.set('');
        },
        error: () => this.labelCreateError.set('Could not create label. Please try again.'),
      });
  }

  protected setPriority(value: string): void {
    const priorityId = Number(value);
    if (!this.priorities().some((priority) => priority.priorityId === priorityId)) return;
    this.form.controls.priorityId.setValue(priorityId);
    this.form.controls.priorityId.markAsDirty();
    this.clearServerError('priorityId');
  }

  protected setProject(value: string): void {
    const projectId = Number(value);
    if (!this.projectOptions().some((project) => project.projectId === projectId)) return;
    this.form.controls.projectId.setValue(projectId);
    this.form.controls.projectId.markAsDirty();
    this.clearServerError('projectId');
  }

  protected setStatus(value: string): void {
    if (!value) {
      this.form.controls.statusId.setValue(null);
    } else {
      const statusId = Number(value);
      if (!this.statuses().some((status) => status.id === statusId)) return;
      this.form.controls.statusId.setValue(statusId);
    }
    this.form.controls.statusId.markAsDirty();
    this.clearServerError('statusId');
  }

  protected handleEscape(): void {
    if (this.labelPickerOpen()) {
      this.labelPickerOpen.set(false);
      this.labelSearch.set('');
    } else if (this.dialog && this.pendingStreakLoss() === null) {
      this.cancel();
    }
  }

  protected closeLabelPickerIfOutside(event: Event): void {
    if (!this.labelPickerOpen()) return;
    const wrap = this.labelPickerWrap()?.nativeElement;
    const target = event.target;
    if (wrap && target instanceof Node && !wrap.contains(target)) {
      this.labelPickerOpen.set(false);
      this.labelSearch.set('');
    }
  }

  private setLabelSelected(labelId: number, checked: boolean): void {
    if (this.archived() || this.submitting()) return;
    const selected = new Set(this.form.controls.labelIds.value);
    if (checked) selected.add(labelId);
    else selected.delete(labelId);
    this.form.controls.labelIds.setValue([...selected]);
    this.form.controls.labelIds.markAsDirty();
  }

  /** Message for a field, or null. Length and schedule errors show at once; required after leaving. */
  protected fieldError(field: TaskField): string | null {
    const server = this.serverErrors()[field];
    if (server) return server;

    if (field === 'dueDate' && this.form.hasError('endBeforeStart')) {
      return "The end date can't be before the start date.";
    }
    if (field === 'scheduledDate' && this.form.hasError('startDateRequired')) {
      return 'Start date is required.';
    }
    if (field === 'scheduledDate' && this.form.hasError('startDateInPast')) {
      return "The start date can't be before today.";
    }
    if (field === 'recurrenceInterval' && this.form.hasError('recurrenceIntervalInvalid')) {
      return 'Enter a whole number between 2 and 11.';
    }
    if (field === 'recurrenceDays') {
      if (!this.form.hasError('recurrenceDaysRequired')) return null;
      return this.form.controls.recurrence.value === 'monthly'
        ? 'Pick at least one date.'
        : 'Pick at least one day.';
    }
    if (field === 'recurrenceEndDate') {
      if (this.form.hasError('recurrenceEndBeforeStartDate')) {
        return "Repeating can't stop before the task's start date.";
      }
      // Only once the user has tried to save, so picking "Date" doesn't flash an error.
      const endDate = this.form.controls.recurrenceEndDate;
      return this.form.hasError('recurrenceEndDateRequired') && endDate.touched
        ? 'Pick the date the task stops repeating.'
        : null;
    }

    const control = this.form.controls[field];
    const errors = control.errors;
    if (!errors || !(control.touched || control.dirty)) return null;

    if (errors['required']) {
      // Not just for clicking past the title: only once saving was tried, or text was deleted.
      return this.triedSubmit || control.dirty ? 'Task title is required.' : null;
    }
    if (errors['maxlength']) return `Use ${TASK_TITLE_MAX_LENGTH} characters or fewer.`;
    return null;
  }

  private validId(id: number): boolean {
    return Number.isInteger(id) && id > 0;
  }

  private fill(task: Task): void {
    const recurrenceDays = this.defaultRecurrenceDays(task);
    this.form.reset({
      title: task.title,
      description: task.description ?? '',
      priorityId: task.priorityId,
      projectId: task.projectId,
      statusId: task.statusId,
      labelIds: task.labels.map((label) => label.labelId),
      scheduledDate: task.scheduledDate ?? '',
      dueDate: task.recurrence === 'none' ? (task.dueDate ?? '') : '',
      recurrence: task.recurrence,
      recurrenceDays,
      recurrenceInterval: task.recurrenceInterval ?? 1,
      recurrenceIntervalCustom: task.recurrence === 'monthly' && (task.recurrenceInterval ?? 1) > 2,
      recurrenceEnds: task.recurrenceEndDate ? 'date' : 'never',
      recurrenceEndDate: task.recurrenceEndDate ?? '',
    });
    this.lastRecurrence = task.recurrence;
  }

  private defaultRecurrenceDays(task: Task): number[] {
    if (task.recurrenceDays.length) {
      return task.recurrence === 'monthly'
        ? [...new Set(task.recurrenceDays.map(monthDayChoice))].sort((left, right) => left - right)
        : task.recurrenceDays;
    }
    if (task.recurrence === 'none') return task.recurrenceDays;
    const startDate = task.scheduledDate ?? task.dueDate ?? this.today;
    const [year, month, day] = startDate.split('-').map(Number);
    if (task.recurrence === 'weekly') return [new Date(year, month - 1, day).getDay()];
    if (task.recurrence === 'monthly') return [monthDayChoice(day)];
    return [];
  }

  /** As the API expects them: trimmed, with empty optional fields as null. */
  private values(): CreateTaskRequest {
    const {
      title,
      description,
      priorityId,
      projectId,
      statusId,
      scheduledDate,
      dueDate,
      recurrence,
      recurrenceDays,
      recurrenceInterval,
      recurrenceEnds,
      recurrenceEndDate,
    } = this.form.getRawValue();
    return {
      // Left out if the Inbox never loaded; the server then uses the Inbox itself.
      projectId: projectId || undefined,
      statusId,
      priorityId,
      title: title.trim(),
      description: description.trim() || null,
      scheduledDate: scheduledDate || null,
      dueDate: recurrence === 'none' ? dueDate || null : null,
      recurrence,
      // Drop selected days after switching from weekly/monthly to another recurrence.
      recurrenceDays: recurrence === 'weekly' || recurrence === 'monthly' ? recurrenceDays : [],
      recurrenceInterval: recurrence === 'monthly' ? recurrenceInterval : 1,
      recurrenceEndDate:
        recurrence !== 'none' && recurrenceEnds === 'date' ? recurrenceEndDate || null : null,
    };
  }

  private changes(): TaskChanges {
    const task = this.task();
    const changes: TaskChanges = { details: {}, schedule: {} };
    if (!task) return changes;

    const values = this.values();
    const { details, schedule } = changes;
    const currentRecurrenceDays = this.defaultRecurrenceDays(task);
    if (values.title !== task.title) details.title = values.title;
    if (values.description !== task.description) details.description = values.description;
    if (values.priorityId !== task.priorityId) details.priorityId = values.priorityId;
    if (values.projectId !== task.projectId) details.projectId = values.projectId;
    if (values.statusId !== (task.statusId ?? null)) details.statusId = values.statusId;
    if (values.scheduledDate !== task.scheduledDate) schedule.scheduledDate = values.scheduledDate;
    if (
      values.dueDate !== task.dueDate &&
      (values.recurrence === 'none' || task.recurrence === 'none')
    ) {
      schedule.dueDate = values.dueDate;
    }
    // The rule is saved as a whole, so any part changing sends all of it.
    if (
      values.recurrence !== task.recurrence ||
      values.recurrenceDays.join() !== currentRecurrenceDays.join() ||
      values.recurrenceInterval !== (task.recurrenceInterval ?? 1) ||
      values.recurrenceEndDate !== task.recurrenceEndDate
    ) {
      schedule.recurrence = values.recurrence;
      schedule.recurrenceDays = values.recurrenceDays;
      schedule.recurrenceInterval = values.recurrenceInterval;
      schedule.recurrenceEndDate = values.recurrenceEndDate;
    }
    return changes;
  }

  private labelsChanged(): boolean {
    const current = this.task()?.labels.map((label) => label.labelId) ?? [];
    const selected = this.form.controls.labelIds.value;
    return (
      [...current].sort((a, b) => a - b).join(',') !== [...selected].sort((a, b) => a - b).join(',')
    );
  }

  private create(): void {
    const request = this.values();
    const labelIds = this.form.controls.labelIds.value;
    this.submitting.set(true);
    this.tasks
      .create(request)
      .pipe(
        switchMap((task) =>
          labelIds.length
            ? this.labelsApi
                .syncTaskLabels(task.taskId, [], labelIds)
                .pipe(map((labels) => ({ ...task, labels })))
            : of(task),
        ),
        tap((task) => this.tasksStore.patch(task.taskId, { labels: task.labels })),
        finalize(() => this.submitting.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (task) => this.created.emit(task),
        error: (error: unknown) => this.showError(error),
      });
  }

  private update(): void {
    const task = this.task();
    if (!task || !this.canSave()) return;
    const labelIds = this.form.controls.labelIds.value;
    const syncLabels = this.labelsChanged()
      ? this.labelsApi.syncTaskLabels(
          task.taskId,
          task.labels.map((label) => label.labelId),
          labelIds,
        )
      : of(task.labels);

    this.submitting.set(true);
    this.tasks
      .save(task.taskId, this.changes())
      .pipe(
        switchMap(() =>
          syncLabels.pipe(tap((labels) => this.tasksStore.patch(task.taskId, { labels }))),
        ),
        finalize(() => this.submitting.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.recurrenceChangeConfirmed = false;
          const updated = this.task();
          if (updated) {
            this.fill(updated);
            this.updated.emit(updated);
          }
          this.saved.set('Changes saved.');
        },
        // The store keeps whatever part did save, so Save then offers only what is left.
        error: (error: unknown) => this.showError(error),
      });
  }

  private recurrenceRuleChanged(): boolean {
    const task = this.task();
    if (!task) return false;
    const values = this.values();
    return (
      values.recurrence !== task.recurrence ||
      values.recurrenceDays.join() !== this.defaultRecurrenceDays(task).join() ||
      values.recurrenceInterval !== (task.recurrenceInterval ?? 1) ||
      values.recurrenceEndDate !== task.recurrenceEndDate
    );
  }

  private loadStreakWarning(): void {
    const task = this.task();
    if (!task || this.loadingStreakWarning()) return;
    this.loadingStreakWarning.set(true);
    this.streaks
      .get(task.taskId)
      .pipe(
        finalize(() => this.loadingStreakWarning.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (streak) => {
          if (streak.currentStreak > 0) this.pendingStreakLoss.set(streak.currentStreak);
          else this.update();
        },
        error: () => this.formError.set('Could not load the current streak. Please try again.'),
      });
  }

  /** Shows a failed save next to the field it is about; the user's input is kept. */
  private showError(error: unknown): void {
    const { message, field, notFound } = mapTaskError(error);
    if (notFound) {
      this.formError.set(message);
      // The list is out of date; reload it so the missing task disappears.
      this.tasks.refresh(this.projectId).subscribe({ error: () => {} });
      return;
    }
    if (field) this.serverErrors.set({ [field]: message });
    else this.formError.set(message);
  }
}

function monthDayChoice(day: number): number {
  if (day === 1 || day === 15 || day === 32) return day;
  return day < 9 ? 1 : day < 23 ? 15 : 32;
}
