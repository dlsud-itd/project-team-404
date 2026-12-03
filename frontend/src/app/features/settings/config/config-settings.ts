import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators, type FormControl } from '@angular/forms';
import { finalize, startWith } from 'rxjs';
import { ToastService } from '../../../shared/services/toast.service';
import { settingsSaveError } from '../services/settings.service';
import { SettingsStore } from '../state/settings.store';
import {
  DEFAULT_SETTINGS,
  TASK_LIMIT_MIN,
  type SettingsChanges,
  type UserSettings,
} from '../types/user-settings.types';

type LimitField =
  | 'todayTaskLimit'
  | 'upcomingTaskLimit'
  | 'overdueTaskLimit'
  | 'listTaskLimit'
  | 'tableTaskLimit'
  | 'boardTaskLimit'
  | 'timelineTaskLimit';

const LIMIT_FIELDS: readonly LimitField[] = [
  'todayTaskLimit',
  'upcomingTaskLimit',
  'overdueTaskLimit',
  'listTaskLimit',
  'tableTaskLimit',
  'boardTaskLimit',
  'timelineTaskLimit',
];

interface LimitFieldInfo {
  key: LimitField;
  id: string;
  label: string;
  hint: string;
  min: number;
}

/**
 * /settings/config: dashboard and task view limits, Vacation Mode and days off.
 */
@Component({
  selector: 'app-config-settings',
  imports: [ReactiveFormsModule],
  templateUrl: './config-settings.html',
  styleUrl: './config-settings.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfigSettings {
  protected readonly store = inject(SettingsStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toast = inject(ToastService);

  protected readonly dashboardFields: readonly LimitFieldInfo[] = [
    {
      key: 'todayTaskLimit',
      id: 'today-task-limit',
      label: 'Tasks shown in Today',
      hint: 'Today dashboard widget and Current column.',
      min: TASK_LIMIT_MIN,
    },
    {
      key: 'upcomingTaskLimit',
      id: 'upcoming-task-limit',
      label: 'Tasks shown in Upcoming',
      hint: 'Upcoming dashboard widget and Upcoming column.',
      min: TASK_LIMIT_MIN,
    },
    {
      key: 'overdueTaskLimit',
      id: 'overdue-task-limit',
      label: 'Tasks shown in Overdue',
      hint: 'Overdue dashboard widget and Overdue column.',
      min: TASK_LIMIT_MIN,
    },
  ];
  protected readonly viewFields: readonly LimitFieldInfo[] = [
    {
      key: 'listTaskLimit',
      id: 'list-task-limit',
      label: 'Tasks shown in the List view',
      hint: 'List view and completed task history.',
      min: TASK_LIMIT_MIN,
    },
    {
      key: 'tableTaskLimit',
      id: 'table-task-limit',
      label: 'Tasks shown in the Table view',
      hint: 'Table view.',
      min: TASK_LIMIT_MIN,
    },
    {
      key: 'boardTaskLimit',
      id: 'board-task-limit',
      label: 'Tasks per Board column',
      hint: 'Each Board column.',
      min: TASK_LIMIT_MIN,
    },
    {
      key: 'timelineTaskLimit',
      id: 'timeline-task-limit',
      label: 'Tasks shown in the Timeline',
      hint: 'Timeline view.',
      min: TASK_LIMIT_MIN,
    },
  ];
  /** The form's two sections; one Save covers both. */
  protected readonly groups = [
    {
      title: 'Dashboard',
      note: 'Choose how many tasks each Dashboard widget and matching Home dashboard column shows.',
      fields: this.dashboardFields,
    },
    {
      title: 'Task views',
      note: 'How many tasks the List, Table, Board and Timeline views show before “Show more”.',
      fields: this.viewFields,
    },
  ];
  private readonly fieldInfo = new Map(
    [...this.dashboardFields, ...this.viewFields].map((field) => [field.key, field]),
  );

  private readonly taskLimit = limitValidators(TASK_LIMIT_MIN);
  protected readonly form = inject(FormBuilder).group({
    todayTaskLimit: [this.store.todayLimit() as number | null, this.taskLimit],
    upcomingTaskLimit: [this.store.upcomingLimit() as number | null, this.taskLimit],
    overdueTaskLimit: [this.store.overdueLimit() as number | null, this.taskLimit],
    listTaskLimit: [this.store.listLimit() as number | null, this.taskLimit],
    tableTaskLimit: [this.store.tableLimit() as number | null, this.taskLimit],
    boardTaskLimit: [this.store.boardLimit() as number | null, this.taskLimit],
    timelineTaskLimit: [this.store.timelineLimit() as number | null, this.taskLimit],
  });
  private readonly value = toSignal(
    this.form.valueChanges.pipe(startWith(this.form.getRawValue())),
    { initialValue: this.form.getRawValue() },
  );
  private readonly status = toSignal(this.form.statusChanges.pipe(startWith(this.form.status)), {
    initialValue: this.form.status,
  });

  protected readonly saving = signal(false);
  protected readonly saved = signal<string | null>(null);
  protected readonly saveError = signal<string | null>(null);
  protected readonly vacationMode = signal(this.store.settings().vacationMode);
  protected readonly daysOff = signal([...this.store.settings().daysOff]);
  protected readonly weekDays = [
    { value: 1, label: 'Mon' },
    { value: 2, label: 'Tue' },
    { value: 3, label: 'Wed' },
    { value: 4, label: 'Thu' },
    { value: 5, label: 'Fri' },
    { value: 6, label: 'Sat' },
    { value: 7, label: 'Sun' },
  ] as const;

  /** Whether the fields differ from what is saved. */
  protected readonly changed = computed(() => {
    const value = this.value();
    const saved = this.store.settings();
    return (
      LIMIT_FIELDS.some((key) => value[key] !== saved[key]) ||
      this.vacationMode() !== saved.vacationMode ||
      this.daysOff().join(',') !== saved.daysOff.join(',')
    );
  });
  protected readonly canSave = computed(
    () => this.store.loaded() && this.changed() && this.status() === 'VALID' && !this.saving(),
  );
  protected readonly atDefaults = computed(() => {
    const saved = this.store.settings();
    return (
      LIMIT_FIELDS.every((key) => saved[key] === DEFAULT_SETTINGS[key]) &&
      saved.dashboardProjectLimit === DEFAULT_SETTINGS.dashboardProjectLimit &&
      !saved.vacationMode &&
      saved.daysOff.length === 0
    );
  });

  constructor() {
    this.store.load();
    // Fresh settings from the server fill the fields unless the user has started editing.
    effect(() => {
      const saved = this.store.settings();
      untracked(() => {
        if (this.form.pristine) this.form.setValue(limitsOf(saved));
        if (this.form.pristine) {
          this.vacationMode.set(saved.vacationMode);
          this.daysOff.set([...saved.daysOff]);
        }
      });
    });
  }

  protected control(key: LimitField): FormControl<number | null> {
    return this.form.controls[key];
  }

  /** The validation message for a field, once the user has touched or changed it. */
  protected message(key: LimitField): string | null {
    const control = this.control(key);
    if (control.valid || (control.pristine && control.untouched)) return null;
    if (control.hasError('required')) return 'Enter a number.';
    if (control.hasError('pattern')) return 'Use a whole number.';
    if (control.hasError('min'))
      return `Choose a number of at least ${this.fieldInfo.get(key)!.min}.`;
    return null;
  }

  /** The −/+ buttons: decrease no lower than one, with no configured upper limit. */
  protected step(key: LimitField, delta: -1 | 1): void {
    const control = this.control(key);
    const current = Number.isFinite(control.value)
      ? Math.round(control.value!)
      : DEFAULT_SETTINGS[key];
    const { min } = this.fieldInfo.get(key)!;
    const next = Math.max(min, current + delta);
    control.setValue(next);
    control.markAsDirty();
    control.markAsTouched();
    this.saved.set(null);
  }

  protected canStep(key: LimitField, delta: -1 | 1): boolean {
    const value = this.control(key).value;
    if (value === null || !Number.isFinite(value)) return true;
    const { min } = this.fieldInfo.get(key)!;
    return delta < 0 ? value > min : true;
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (!this.canSave()) return;
    const value = this.form.getRawValue();
    this.persist({
      ...(Object.fromEntries(LIMIT_FIELDS.map((key) => [key, value[key]!])) as Record<
        LimitField,
        number
      >),
      vacationMode: this.vacationMode(),
      daysOff: this.daysOff(),
    });
  }

  /** Saves the default limits right away. */
  protected resetToDefaults(): void {
    if (this.saving() || !this.store.loaded()) return;
    this.persist(
      {
        ...limitsOf(DEFAULT_SETTINGS),
        dashboardTaskLimit: DEFAULT_SETTINGS.dashboardTaskLimit,
        dashboardProjectLimit: DEFAULT_SETTINGS.dashboardProjectLimit,
        vacationMode: DEFAULT_SETTINGS.vacationMode,
        daysOff: DEFAULT_SETTINGS.daysOff,
      },
      'Productivity settings reset to the defaults.',
    );
  }

  protected setVacationMode(enabled: boolean): void {
    this.vacationMode.set(enabled);
    this.form.markAsDirty();
    this.saved.set(null);
  }

  protected toggleDayOff(day: number, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.daysOff.update((days) =>
      checked ? [...days, day].sort((a, b) => a - b) : days.filter((value) => value !== day),
    );
    this.form.markAsDirty();
    this.saved.set(null);
  }

  private persist(changes: SettingsChanges, successMessage = 'Productivity settings saved.'): void {
    this.saving.set(true);
    this.saved.set(null);
    this.saveError.set(null);
    this.store
      .save(changes)
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (settings) => {
          this.form.reset(limitsOf(settings));
          this.vacationMode.set(settings.vacationMode);
          this.daysOff.set([...settings.daysOff]);
          this.saved.set(successMessage);
          this.toast.neutral(successMessage.replace(/\.$/, ''));
        },
        error: (error: unknown) =>
          this.saveError.set(
            settingsSaveError(error, "Couldn't save your productivity settings. Please try again."),
          ),
      });
  }
}

function limitValidators(min: number) {
  return [Validators.required, Validators.min(min), Validators.pattern(/^-?\d+$/)];
}

/** Just the limit fields of a settings object. */
function limitsOf(settings: Pick<UserSettings, LimitField>): Record<LimitField, number> {
  return Object.fromEntries(LIMIT_FIELDS.map((key) => [key, settings[key]])) as Record<
    LimitField,
    number
  >;
}
