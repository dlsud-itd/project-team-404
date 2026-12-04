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

/** The form's two numbers; each one is saved to every setting in its group. */
type GroupKey = 'dashboardLimit' | 'viewLimit';

interface LimitGroup {
  key: GroupKey;
  id: string;
  title: string;
  note: string;
  label: string;
  /** Where the number applies, shown as chips. */
  applies: readonly string[];
  min: number;
  /** The saved settings this number applies to. The first one is shown when they differ. */
  fields: readonly LimitField[];
}

const GROUPS: readonly LimitGroup[] = [
  {
    key: 'dashboardLimit',
    id: 'dashboard-task-limit',
    title: 'Dashboard',
    note: 'How many tasks each Dashboard widget and Home column shows.',
    label: 'Tasks per section',
    applies: ['Today', 'Upcoming', 'Overdue'],
    min: TASK_LIMIT_MIN,
    fields: ['todayTaskLimit', 'upcomingTaskLimit', 'overdueTaskLimit'],
  },
  {
    key: 'viewLimit',
    id: 'view-task-limit',
    title: 'Task views',
    note: 'How many tasks each view shows before “Show more”.',
    label: 'Tasks per view',
    applies: ['List', 'Table', 'Board columns', 'Timeline'],
    min: TASK_LIMIT_MIN,
    fields: ['listTaskLimit', 'tableTaskLimit', 'boardTaskLimit', 'timelineTaskLimit'],
  },
];

const LIMIT_FIELDS: readonly LimitField[] = GROUPS.flatMap((group) => group.fields);

/** /settings/config: one task limit for the dashboard and one for the task views. */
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

  protected readonly groups = GROUPS;
  private readonly groupInfo = new Map(GROUPS.map((group) => [group.key, group]));

  private readonly taskLimit = limitValidators(TASK_LIMIT_MIN);
  protected readonly form = inject(FormBuilder).group({
    dashboardLimit: [
      groupValue(this.store.settings(), 'dashboardLimit') as number | null,
      this.taskLimit,
    ],
    viewLimit: [groupValue(this.store.settings(), 'viewLimit') as number | null, this.taskLimit],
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

  /**
   * Whether an edited number differs from what is saved for any setting in its group. Settings
   * saved before they were combined may differ within a group; that alone does not count, but
   * any edit saves the one number to them all.
   */
  protected readonly changed = computed(() => {
    const value = this.value();
    const saved = this.store.settings();
    if (!this.form.dirty) return false;
    return GROUPS.some((group) => group.fields.some((field) => saved[field] !== value[group.key]));
  });
  protected readonly canSave = computed(
    () => this.store.loaded() && this.changed() && this.status() === 'VALID' && !this.saving(),
  );
  protected readonly atDefaults = computed(() => {
    const saved = this.store.settings();
    const defaults = defaultChanges();
    return (
      LIMIT_FIELDS.every((field) => saved[field] === defaults[field]) &&
      saved.dashboardProjectLimit === DEFAULT_SETTINGS.dashboardProjectLimit
    );
  });

  constructor() {
    this.store.load();
    // Fresh settings from the server fill the fields unless the user has started editing.
    effect(() => {
      const saved = this.store.settings();
      untracked(() => {
        if (this.form.pristine) this.form.setValue(valuesOf(saved));
      });
    });
  }

  /** "Applies to Today, Upcoming and Overdue.", read out in place of the chips. */
  protected appliesTo(group: LimitGroup): string {
    const places = [...group.applies];
    const last = places.pop();
    return `Applies to ${places.join(', ')} and ${last}.`;
  }

  protected control(key: GroupKey): FormControl<number | null> {
    return this.form.controls[key];
  }

  /** The validation message for a field, once the user has touched or changed it. */
  protected message(key: GroupKey): string | null {
    const control = this.control(key);
    if (control.valid || (control.pristine && control.untouched)) return null;
    if (control.hasError('required')) return 'Enter a number.';
    if (control.hasError('pattern')) return 'Use a whole number.';
    if (control.hasError('min'))
      return `Choose a number of at least ${this.groupInfo.get(key)!.min}.`;
    return null;
  }

  /** The −/+ buttons: decrease no lower than one, with no configured upper limit. */
  protected step(key: GroupKey, delta: -1 | 1): void {
    const control = this.control(key);
    const group = this.groupInfo.get(key)!;
    const current = Number.isFinite(control.value)
      ? Math.round(control.value!)
      : DEFAULT_SETTINGS[group.fields[0]];
    control.setValue(Math.max(group.min, current + delta));
    control.markAsDirty();
    control.markAsTouched();
    this.saved.set(null);
  }

  protected canStep(key: GroupKey, delta: -1 | 1): boolean {
    const value = this.control(key).value;
    if (value === null || !Number.isFinite(value)) return true;
    return delta < 0 ? value > this.groupInfo.get(key)!.min : true;
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (!this.canSave()) return;
    const value = this.form.getRawValue();
    this.persist(spread({ dashboardLimit: value.dashboardLimit!, viewLimit: value.viewLimit! }));
  }

  /** Saves the default limits right away. */
  protected resetToDefaults(): void {
    if (this.saving() || !this.store.loaded()) return;
    this.persist(
      {
        ...defaultChanges(),
        dashboardTaskLimit: DEFAULT_SETTINGS.dashboardTaskLimit,
        dashboardProjectLimit: DEFAULT_SETTINGS.dashboardProjectLimit,
        // No longer shown here; reset so nothing left switched on is out of reach.
        vacationMode: DEFAULT_SETTINGS.vacationMode,
        daysOff: DEFAULT_SETTINGS.daysOff,
      },
      'Productivity settings reset to the defaults.',
    );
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
          this.form.reset(valuesOf(settings));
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

/** A group's number: its first setting's value. */
function groupValue(settings: Pick<UserSettings, LimitField>, key: GroupKey): number {
  const group = GROUPS.find((item) => item.key === key)!;
  return settings[group.fields[0]];
}

function valuesOf(settings: Pick<UserSettings, LimitField>): Record<GroupKey, number> {
  return {
    dashboardLimit: groupValue(settings, 'dashboardLimit'),
    viewLimit: groupValue(settings, 'viewLimit'),
  };
}

/** Each group's number written to every setting in that group. */
function spread(values: Record<GroupKey, number>): Record<LimitField, number> {
  return Object.fromEntries(
    GROUPS.flatMap((group) => group.fields.map((field) => [field, values[group.key]])),
  ) as Record<LimitField, number>;
}

/** The defaults, one number per group: each group's first setting's default. */
function defaultChanges(): Record<LimitField, number> {
  return spread(valuesOf(DEFAULT_SETTINGS));
}
