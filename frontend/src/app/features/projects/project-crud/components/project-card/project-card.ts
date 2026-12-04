import { CdkContextMenuTrigger, CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { ToastService } from '../../../../../shared/services/toast.service';
import { CreatedUpdatedTimestamps } from '../../../../../shared/components/created-updated-timestamps/created-updated-timestamps';
import { ConfirmDialog } from '../../../../archive/components/confirm-dialog/confirm-dialog';
import { ArchiveUndoService } from '../../../../archive/services/archive-undo.service';
import { settingsSaveError } from '../../../../settings/services/settings.service';
import { SettingsStore } from '../../../../settings/state/settings.store';
import { TaskService } from '../../../../tasks/task-crud/services/task.service';
import { mapProjectError } from '../../mappers/project-error.mapper';
import { ProjectOrganizationService } from '../../../project-organization/services/project-organization.service';
import { ProjectsStore } from '../../../shared/state/projects.store';
import type { Project } from '../../../shared/types/project.types';
import { projectPermissions } from '../../utils/project-permissions.util';
import { ProjectIcon } from '../../../shared/components/project-icon/project-icon';

/**
 * One project on the Projects page: its name (with its icon in its color), a favorite star,
 * and a ⋯ menu. Clicking the card opens the project's tasks in the Tasks tab, as the sidebar
 * does. The ⋯ menu, or a right-click on the card, has Edit, "Set as default project" and
 * Archive. Projects are deleted for good only from the Archive page.
 */
@Component({
  selector: 'app-project-card',
  imports: [
    CdkMenuTrigger,
    CdkContextMenuTrigger,
    CdkMenu,
    CdkMenuItem,
    ConfirmDialog,
    CreatedUpdatedTimestamps,
    ProjectIcon,
    RouterLink,
  ],
  template: `
    <!-- Right-clicking the card opens the same menu as its ⋯ button. -->
    <article class="card" [class.inbox]="project().isInbox" [cdkContextMenuTriggerFor]="menu">
      <app-project-icon class="project-icon" [icon]="project().icon" [color]="project().color" />

      <div class="body">
        <h3 class="name">
          <!-- The link covers the whole card (see .open-link::after), so a click anywhere opens
               the project's tasks; the star and ⋯ buttons sit above it. -->
          <a
            class="open-link name-text"
            routerLink="/home"
            [queryParams]="{ tab: 'tasks', project: project().projectId }"
            [attr.aria-label]="project().name"
            >{{ project().name }}</a
          >
          @if (isDefault()) {
            <span class="tag">Default</span>
          }
        </h3>
        @if (project().description; as description) {
          <p class="description">{{ description }}</p>
        }
        @if (!project().isInbox) {
          <app-created-updated-timestamps
            class="updated"
            [updatedAt]="project().updatedAt ?? project().createdAt ?? null"
          />
        }
      </div>

      <div class="actions">
        @if (!project().isInbox) {
          <button
            type="button"
            class="icon star"
            [class.on]="project().isFavorite"
            [attr.aria-pressed]="project().isFavorite"
            [attr.aria-label]="(project().isFavorite ? 'Unstar ' : 'Star ') + project().name"
            [disabled]="starring()"
            (click)="toggleFavorite()"
          >
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M8 1.8l1.9 3.9 4.3.6-3.1 3 .7 4.3L8 11.6l-3.8 2 .7-4.3-3.1-3 4.3-.6z" />
            </svg>
          </button>
        }
        <button
          type="button"
          class="icon more"
          [attr.aria-label]="'More actions for ' + project().name"
          [cdkMenuTriggerFor]="menu"
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <circle cx="3.5" cy="8" r="1.25" />
            <circle cx="8" cy="8" r="1.25" />
            <circle cx="12.5" cy="8" r="1.25" />
          </svg>
        </button>
      </div>
    </article>

    <ng-template #menu>
      <div class="menu" cdkMenu [attr.aria-label]="'Actions for ' + project().name">
        @if (permissions().canEdit) {
          <button type="button" class="item" cdkMenuItem (cdkMenuItemTriggered)="edit()">
            Edit
          </button>
        }
        <button
          type="button"
          class="item"
          cdkMenuItem
          [cdkMenuItemDisabled]="isDefault()"
          (cdkMenuItemTriggered)="setAsDefault()"
        >
          {{ isDefault() ? 'Default project' : 'Set as default project' }}
        </button>
        @if (permissions().canEdit) {
          <div class="separator" role="separator"></div>
          <button
            type="button"
            class="item"
            cdkMenuItem
            [cdkMenuItemDisabled]="isDefault() || checkingArchive()"
            (cdkMenuItemTriggered)="archive()"
          >
            <svg class="glyph" viewBox="0 0 24 24" aria-hidden="true">
              <rect x="3" y="4" width="18" height="5" rx="1" />
              <path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4" />
            </svg>
            Archive
          </button>
        }
      </div>
    </ng-template>

    @if (unfinishedTaskCount(); as count) {
      <app-confirm-dialog
        animate.leave="dialog-host-leave"
        [title]="'Archive “' + project().name + '”?'"
        confirmLabel="Archive"
        busyLabel="Archiving…"
        (confirmed)="confirmArchive()"
        (cancelled)="cancelArchive()"
      >
        Are you sure? There {{ count === 1 ? 'is' : 'are' }}
        <a
          class="unfinished-link"
          routerLink="/home"
          [queryParams]="{ tab: 'tasks', project: project().projectId }"
          (click)="cancelArchive()"
          >{{ count === 1 ? '1 unfinished task' : count + ' unfinished tasks' }}</a
        >
        in this project. Archiving it will also archive its tasks.
      </app-confirm-dialog>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .unfinished-link {
      color: var(--theme-primary);
      font-weight: 600;
      text-decoration: underline;
      text-underline-offset: 2px;
      cursor: pointer;

      &:hover {
        filter: brightness(1.15);
      }

      &:focus-visible {
        outline: 2px solid var(--theme-primary);
        outline-offset: 2px;
        border-radius: 2px;
      }
    }
    .card {
      position: relative;
      display: flex;
      align-items: flex-start;
      gap: 0.75rem;
      box-sizing: border-box;
      height: 100%;
      padding: 0.875rem 0.625rem 0.875rem 1rem;
      border-radius: 0.5rem;
      background: var(--theme-surface);
      color: var(--theme-text);
      box-shadow: var(--elevation-1);
      transition: background-color var(--duration-fast) var(--ease-out);
      &:hover {
        background: color-mix(in srgb, var(--theme-surface), var(--theme-text) 3%);
      }
    }
    .inbox {
      box-shadow: inset 0 0 0 1px var(--divider);
      background: transparent;
    }
    /* The project's icon, drawn in its color. */
    .project-icon {
      flex-shrink: 0;
      width: 1.125rem;
      height: 1.125rem;
      margin-top: 0.3125rem;
    }
    .body {
      flex: 1;
      min-width: 0;
      padding-top: 0.25rem;
    }
    .name {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      min-width: 0;
      margin: 0;
      font-size: var(--text-md);
      font-weight: 600;
    }
    .name-text {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .open-link {
      color: inherit;
      text-decoration: none;
      outline: none;
      /* Stretched over the whole card, so the card itself is the click target. */
      &::after {
        content: '';
        position: absolute;
        inset: 0;
        border-radius: inherit;
      }
      &:focus-visible::after {
        border-radius: 0.5rem;
        outline: 2px solid var(--theme-primary);
        outline-offset: 2px;
      }
    }
    .tag {
      flex-shrink: 0;
      padding: 0.0625rem 0.4375rem;
      border-radius: 999px;
      background: var(--active-bg);
      color: var(--ink-muted);
      font-size: var(--text-xs);
      font-weight: 500;
    }
    .description {
      display: -webkit-box;
      margin: 0.25rem 0 0;
      overflow: hidden;
      color: var(--ink-muted);
      font-size: var(--text-sm);
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
      line-clamp: 2;
    }
    .updated {
      display: block;
      margin-top: 0.5rem;
    }
    /* Above the card-wide link, so the star and ⋯ stay their own buttons. */
    .actions {
      position: relative;
      z-index: 1;
      display: flex;
      flex-shrink: 0;
      gap: 0.125rem;
    }
    .icon {
      display: grid;
      place-items: center;
      width: 2rem;
      height: 2rem;
      padding: 0;
      border: 0;
      border-radius: 0.375rem;
      background: none;
      color: var(--ink-muted);
      cursor: pointer;
      transition:
        background-color var(--duration-fast) var(--ease-out),
        color var(--duration-fast) var(--ease-out);
      svg {
        width: 1rem;
        height: 1rem;
        fill: currentColor;
      }
      &:hover,
      &[aria-expanded='true'] {
        background: var(--hover-bg);
        color: var(--ink);
      }
      &:disabled {
        cursor: progress;
        opacity: 0.6;
      }
      &:focus-visible {
        outline: 2px solid var(--theme-primary);
        outline-offset: 1px;
      }
      @media (pointer: coarse) {
        width: 2.5rem;
        height: 2.5rem;
      }
    }
    .star svg {
      fill: none;
      stroke: currentColor;
      stroke-width: 1.3;
      stroke-linejoin: round;
    }
    /* A starred project uses the one accent color rather than a separate yellow. */
    .star.on {
      color: var(--theme-primary);
      svg {
        fill: currentColor;
      }
    }
    .menu {
      min-width: 13rem;
      padding: 0.25rem;
      border-radius: 0.5rem;
      background: var(--theme-surface);
      box-shadow: var(--elevation-2);
    }
    .item {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      width: 100%;
      padding: 0.5rem 0.625rem;
      border: 0;
      border-radius: 0.25rem;
      background: none;
      color: var(--ink);
      font: inherit;
      font-size: var(--text-base);
      text-align: left;
      cursor: pointer;
      transition: background-color var(--duration-fast) var(--ease-out);
      &:hover,
      &:focus {
        background: var(--hover-bg);
        outline: none;
      }
      &.cdk-keyboard-focused {
        outline: 2px solid var(--theme-primary);
        outline-offset: -2px;
      }
      &[aria-disabled='true'] {
        color: var(--ink-muted);
        cursor: default;
      }
    }
    .glyph {
      width: 1rem;
      height: 1rem;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .separator {
      height: 1px;
      margin: 0.25rem 0.375rem;
      background: var(--divider);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectCard {
  readonly project = input.required<Project>();

  private readonly store = inject(ProjectsStore);
  private readonly settings = inject(SettingsStore);
  private readonly organization = inject(ProjectOrganizationService);
  private readonly tasksApi = inject(TaskService);
  private readonly archiveUndo = inject(ArchiveUndoService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly permissions = computed(() => projectPermissions(this.project()));
  /** Whether new tasks go to this project; the Inbox is the default until another is chosen. */
  protected readonly isDefault = computed(
    () => this.store.defaultProject()?.projectId === this.project().projectId,
  );
  protected readonly starring = signal(false);
  protected readonly checkingArchive = signal(false);
  /** Unfinished task count awaiting user confirmation before archiving the project. */
  protected readonly unfinishedTaskCount = signal<number | null>(null);

  /** Starred projects are the ones pinned to the dashboard. */
  protected toggleFavorite(): void {
    const project = this.project();
    const isFavorite = !project.isFavorite;
    this.starring.set(true);
    this.organization.setFavorite(project, isFavorite).subscribe({
      next: () => {
        this.starring.set(false);
        if (isFavorite) this.toast.success(`“${project.name}” added to favorites`);
        else this.toast.neutral(`“${project.name}” removed from favorites`);
      },
      error: (error: unknown) => {
        this.starring.set(false);
        this.toast.error(`Your change wasn't saved. ${mapProjectError(error).message}`);
      },
    });
  }

  protected edit(): void {
    this.store.editing.set(this.project().projectId);
  }

  protected setAsDefault(): void {
    const project = this.project();
    // The Inbox is the fallback, so choosing it clears the setting.
    const defaultProjectId = project.isInbox ? null : project.projectId;
    this.settings.save({ defaultProjectId }).subscribe({
      next: () => this.toast.info(`New tasks will go to “${project.name}”.`),
      // The server's reason when it gives one, so a failure is never a mystery.
      error: (error: unknown) =>
        this.toast.error(
          settingsSaveError(
            error,
            `Couldn't make “${project.name}” the default. Please try again.`,
          ),
        ),
    });
  }

  /**
   * Checks for unfinished tasks before archiving. If any exist, asks for confirmation first;
   * otherwise archives at once and offers Undo for 5 seconds.
   */
  protected archive(): void {
    const project = this.project();
    if (this.isDefault()) {
      this.toast.error('The default project cannot be archived.');
      return;
    }
    if (this.checkingArchive()) return;
    this.checkingArchive.set(true);
    this.tasksApi
      .list({ projectId: project.projectId, status: 'active' })
      .pipe(
        finalize(() => this.checkingArchive.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (tasks) => {
          if (tasks.length > 0) {
            this.unfinishedTaskCount.set(tasks.length);
          } else {
            this.performArchive();
          }
        },
        error: () => {
          this.toast.error(`Couldn't check tasks for “${project.name}”. Please try again.`);
        },
      });
  }

  protected confirmArchive(): void {
    this.unfinishedTaskCount.set(null);
    this.performArchive();
  }

  protected cancelArchive(): void {
    this.unfinishedTaskCount.set(null);
  }

  private performArchive(): void {
    const project = this.project();
    this.archiveUndo.archive({ kind: 'project', id: project.projectId, name: project.name });
  }
}
