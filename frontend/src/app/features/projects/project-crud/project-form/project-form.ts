import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  type OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import {
  PROJECT_DESCRIPTION_MAX_LENGTH,
  PROJECT_NAME_MAX_LENGTH,
  type CreateProjectRequest,
  type Project,
  type ProjectField,
  type UpdateProjectRequest,
} from '../../shared/types/project.types';
import { ToastService } from '../../../../shared/services/toast.service';
import { ProjectsStore } from '../../shared/state/projects.store';
import { mapProjectError } from '../mappers/project-error.mapper';
import { ProjectService } from '../services/project.service';
import { ProjectOrganizationService } from '../../project-organization/services/project-organization.service';
import { isReadOnlyProject } from '../utils/project-permissions.util';
import { projectNameValidator } from '../validators/project-name.validator';
import {
  DEFAULT_PROJECT_ICON,
  PROJECT_COLORS,
  type ProjectColorOption,
} from '../../shared/project-appearance';
import { ProjectAppearancePicker } from '../../shared/components/project-appearance-picker/project-appearance-picker';

export type ProjectFormMode = 'create' | 'edit';

const HEX_COLOR = /^(#[0-9A-Fa-f]{6})?$/;

type LoadState = 'loading' | 'ready' | 'not-found' | 'error';

@Component({
  selector: 'app-project-form',
  imports: [ReactiveFormsModule, RouterLink, ProjectAppearancePicker],
  templateUrl: './project-form.html',
  styleUrl: './project-form.scss',
  host: {
    '[class.in-dialog]': 'dialog()',
    '(document:keydown.escape)': 'dialog() && cancel()',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectForm implements OnInit {
  private readonly projects = inject(ProjectService);
  private readonly organization = inject(ProjectOrganizationService);
  private readonly projectsStore = inject(ProjectsStore);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute).snapshot;

  /** True inside the project popup; `closed` then replaces navigating away. */
  readonly dialog = input(false);
  /** The project the popup edits; without it the popup creates one. */
  readonly editProjectId = input<number | null>(null);
  readonly closed = output<void>();

  /** The popup with a project, or the `projects/:projectId/edit` route, edits; otherwise it creates. */
  protected mode: ProjectFormMode = 'create';
  private projectId = NaN;

  protected readonly nameMax = PROJECT_NAME_MAX_LENGTH;
  protected readonly descriptionMax = PROJECT_DESCRIPTION_MAX_LENGTH;

  /** The project being edited, as last saved. */
  protected readonly project = signal<Project | null>(null);
  protected readonly loadState = signal<LoadState>('ready');
  protected readonly readOnly = computed(() => {
    const project = this.project();
    return project !== null && isReadOnlyProject(project);
  });

  /** A saved color outside the palette, offered last in the picker so it can be kept. */
  protected readonly extraColor = computed<ProjectColorOption | null>(() => {
    const current = this.project()?.color;
    const known = PROJECT_COLORS.some((c) => c.value.toLowerCase() === current?.toLowerCase());
    return current && !known ? { value: current, label: 'Current color' } : null;
  });

  protected readonly submitting = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly saved = signal<string | null>(null);
  protected readonly serverErrors = signal<Partial<Record<ProjectField, string>>>({});

  /** New projects only: the star next to Name. The project is favorited right after it's made. */
  protected readonly favorite = signal(false);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', projectNameValidator],
    description: ['', Validators.maxLength(PROJECT_DESCRIPTION_MAX_LENGTH)],
    color: ['', Validators.pattern(HEX_COLOR)],
    icon: [DEFAULT_PROJECT_ICON],
  });

  ngOnInit(): void {
    const popupProjectId = this.editProjectId();
    this.mode = popupProjectId !== null || this.route.data['mode'] === 'edit' ? 'edit' : 'create';
    if (this.mode === 'create') return;
    this.projectId = popupProjectId ?? Number(this.route.paramMap.get('projectId'));
    this.form.controls.icon.setValue('');
    this.load();
  }

  protected load(): void {
    if (!Number.isInteger(this.projectId) || this.projectId <= 0) {
      this.loadState.set('not-found');
      return;
    }
    this.loadState.set('loading');
    this.projects
      .get(this.projectId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (project) => {
          this.project.set(project);
          this.form.reset({
            name: project.name,
            description: project.description ?? '',
            color: project.color ?? '',
            icon: project.icon ?? '',
          });
          this.loadState.set('ready');
        },
        error: (error: unknown) =>
          this.loadState.set(mapProjectError(error).notFound ? 'not-found' : 'error'),
      });
  }

  /** In edit mode, Save stays off until something actually changed. */
  protected canSave(): boolean {
    if (this.submitting()) return false;
    return this.mode === 'create' || Object.keys(this.changes()).length > 0;
  }

  protected submit(): void {
    if (this.submitting() || this.readOnly()) return;
    this.formError.set(null);
    this.saved.set(null);
    this.serverErrors.set({});

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    if (this.mode === 'create') this.create();
    else this.update();
  }

  protected cancel(): void {
    if (this.submitting()) return;
    if (this.dialog()) this.closed.emit();
    else void this.router.navigateByUrl('/projects');
  }

  /**
   * Opening the picker moves focus out of Name, which would mark an empty Name as left and show
   * "required" before the user has typed. Choosing an icon first isn't leaving the field.
   */
  protected pickerOpened(): void {
    const name = this.form.controls.name;
    if (!name.value.trim()) name.markAsUntouched();
  }

  protected pickIcon(icon: string): void {
    this.form.controls.icon.setValue(icon);
    this.form.controls.icon.markAsDirty();
    this.clearServerError('icon');
  }

  protected pickColor(color: string): void {
    this.form.controls.color.setValue(color);
    this.form.controls.color.markAsDirty();
    this.clearServerError('color');
  }

  protected clearServerError(field: ProjectField): void {
    if (this.serverErrors()[field]) {
      this.serverErrors.update((errors) => ({ ...errors, [field]: undefined }));
    }
  }

  /** Message for a field, or null. Length errors show while typing; required only after leaving. */
  protected fieldError(field: ProjectField): string | null {
    const server = this.serverErrors()[field];
    if (server) return server;

    const control = this.form.controls[field];
    const errors = control.errors;
    if (!errors || !(control.touched || control.dirty)) return null;

    if (errors['required']) return control.touched ? 'Project name is required.' : null;
    if (errors['maxlength']) {
      const max = field === 'name' ? PROJECT_NAME_MAX_LENGTH : PROJECT_DESCRIPTION_MAX_LENGTH;
      return `Use ${max} characters or fewer.`;
    }
    if (errors['pattern']) return 'Pick one of the colors shown.';
    return null;
  }

  /** The form's values as the API expects them: trimmed, with empty optional fields as null. */
  private values(): CreateProjectRequest {
    const { name, description, color, icon } = this.form.getRawValue();
    return {
      name: name.trim(),
      description: description.trim() || null,
      color: color || null,
      icon: icon || null,
    };
  }

  private changes(): UpdateProjectRequest {
    const project = this.project();
    if (!project) return {};
    const values = this.values();
    const changes: UpdateProjectRequest = {};
    if (values.name !== project.name) changes.name = values.name;
    if (values.description !== project.description) changes.description = values.description;
    if (values.color?.toLowerCase() !== project.color?.toLowerCase()) changes.color = values.color;
    if (values.icon !== (project.icon ?? null)) changes.icon = values.icon;
    return changes;
  }

  private create(): void {
    this.submitting.set(true);
    this.projects
      .create(this.values())
      .pipe(
        finalize(() => this.submitting.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (project) => {
          this.toast.info(`Project “${project.name}” created`);
          if (this.favorite()) this.markFavorite(project);
          this.closed.emit();
          // Take the user straight to the project they just made.
          void this.router.navigate(['/home'], {
            queryParams: { tab: 'tasks', project: project.projectId },
          });
        },
        error: (error: unknown) => this.showError(error),
      });
  }

  private update(): void {
    const project = this.project();
    const changes = this.changes();
    if (!project || Object.keys(changes).length === 0) return;

    this.submitting.set(true);
    this.projects
      .update(project.projectId, changes)
      .pipe(
        finalize(() => this.submitting.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (updated) => {
          this.project.set(updated);
          this.form.reset({
            name: updated.name,
            description: updated.description ?? '',
            color: updated.color ?? '',
            icon: updated.icon ?? '',
          });
          this.toast.neutral(`Changes to “${updated.name}” saved`);
          // The popup closes once saved; the page stays, with a note.
          if (this.dialog()) this.closed.emit();
          else this.saved.set('Changes saved.');
        },
        error: (error: unknown) => this.showError(error),
      });
  }

  /** Stars a just-created project. The project already exists, so a failure only gets a toast. */
  private markFavorite(project: Project): void {
    this.organization.setFavorite(project, true).subscribe({
      error: () =>
        this.toast.error(`“${project.name}” was created, but couldn't be added to favorites.`),
    });
  }

  /** Shows a failed save next to the field it is about; the user's input is kept. */
  private showError(error: unknown): void {
    const { message, field, notFound } = mapProjectError(error);
    if (notFound) {
      // The projects list may render after a tab redirect, so preserve the notice in its store.
      this.projectsStore.setNavigationError(message);
      if (this.dialog()) this.closed.emit();
      void this.router.navigateByUrl('/projects', { state: { error: message } });
      return;
    }
    if (field) this.serverErrors.set({ [field]: message });
    else this.formError.set(message);
  }
}
