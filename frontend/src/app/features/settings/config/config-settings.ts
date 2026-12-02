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
  DASHBOARD_LIMIT_MAX,
  DASHBOARD_LIMIT_MIN,
  DEFAULT_SETTINGS,
  VIEW_LIMIT_MAX,
  VIEW_LIMIT_MIN,
  type SettingsChanges,
} from '../types/user-settings.types';

type LimitField = 'dashboardTaskLimit' | 'listTaskLimit' | 'boardTaskLimit' | 'timelineTaskLimit';

const LIMIT_FIELDS: readonly LimitField[] = [
  'dashboardTaskLimit',
  'listTaskLimit',
  'boardTaskLimit',
  'timelineTaskLimit',
];

interface LimitFieldInfo {
  key: LimitField;
  id: string;
  label: string;
  hint: string;
  min: number;
  max: number;
}

/**
 * /settings/config: dashboard task limits, task view limits, Vacation Mode and days off.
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
      key: 'dashboardTaskLimit',
      id: 'dashboard-task-limit',
      label: 'Tasks per dashboard widget',
      hint: 'Current & Upcoming, Overdue, the Current/Upcoming/Overdue columns and All Tasks.',
      min: DASHBOARD_LIMIT_MIN,
      max: DASHBOARD_LIMIT_MAX,
    },
  ];
  protected readonly viewFields: readonly LimitFieldInfo[] = [
    {
      key: 'listTaskLimit',
      id: 'list-task-limit',
      label: 'Tasks shown in the List view',
      hint: `Default ${DEFAULT_SETTINGS.listTaskLimit}.`,
      min: VIEW_LIMIT_MIN,
      max: VIEW_LIMIT_MAX,
    },
    {
      key: 'boardTaskLimit',
      id: 'board-task-limit',
      label: 'Tasks per Board column',
      hint: `Default ${DEFAULT_SETTINGS.boardTaskLimit}.`,
      min: VIEW_LIMIT_MIN,
      max: VIEW_LIMIT_MAX,
    },
    {
      key: 'timelineTaskLimit',
      id: 'timeline-task-limit',
      label: 'Tasks shown in the Timeline',
      hint: `Default ${DEFAULT_SETTINGS.timelineTaskLimit}.`,
      min: VIEW_LIMIT_MIN,
      max: VIEW_LIMIT_MAX,
    },
  ];
  /** The form's two sections; one Save covers both. */
  protected readonly groups = [
    {
      title: 'Dashboard',
      note: 'Widgets on the Dashboard page and the Home dashboard. When a list has more, it shows “View all” with the full count.',
      fields: this.dashboardFields,
    },
    {
      title: 'Task views',
      note: 'How many tasks the List, Board and Timeline views on the Tasks tab show before “Show more”.',
      fields: this.viewFields,
    },
  ];
  private readonly fieldInfo = new Map(
    [...this.dashboardFields, ...this.viewFields].map((field) => [field.key, field]),
  );

  private readonly dashboardLimit = limitValidators(DASHBOARD_LIMIT_MIN, DASHBOARD_LIMIT_MAX);
  private readonly viewLimit = limitValidators(VIEW_LIMIT_MIN, VIEW_LIMIT_MAX);
  protected readonly form = inject(FormBuilder).group({
    dashboardTaskLimit: [this.store.taskLimit() as number | null, this.dashboardLimit],
    listTaskLimit: [this.store.listLimit() as number | null, this.viewLimit],
    boardTaskLimit: [this.store.boardLimit() as number | null, this.viewLimit],
    timelineTaskLimit: [this.store.timelineLimit() as number | null, this.viewLimit],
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
    if (control.hasError('min') || control.hasError('max')) {
      const { min, max } = this.fieldInfo.get(key)!;
      return `Choose a number from ${min} to ${max}.`;
    }
    return null;
  }

  /** The −/+ buttons: move by one, kept within the allowed range. */
  protected step(key: LimitField, delta: -1 | 1): void {
    const control = this.control(key);
    const current = Number.isFinite(control.value)
      ? Math.round(control.value!)
      : DEFAULT_SETTINGS[key];
    const { min, max } = this.fieldInfo.get(key)!;
    const next = Math.min(max, Math.max(min, current + delta));
    control.setValue(next);
    control.markAsDirty();
    control.markAsTouched();
    this.saved.set(null);
  }

  protected canStep(key: LimitField, delta: -1 | 1): boolean {
    const value = this.control(key).value;
    if (value === null || !Number.isFinite(value)) return true;
    const { min, max } = this.fieldInfo.get(key)!;
    return delta < 0 ? value > min : value < max;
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

function limitValidators(min: number, max: number) {
  return [
    Validators.required,
    Validators.min(min),
    Validators.max(max),
    Validators.pattern(/^-?\d+$/),
  ];
}

/** Just the limit fields of a settings object. */
function limitsOf(settings: Record<LimitField, number>): Record<LimitField, number> {
  return Object.fromEntries(LIMIT_FIELDS.map((key) => [key, settings[key]])) as Record<
    LimitField,
    number
  >;
}
