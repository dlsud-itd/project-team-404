import { CdkDrag, CdkDragHandle, CdkDropList, type CdkDragDrop } from '@angular/cdk/drag-drop';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { ToastService } from '../../../shared/services/toast.service';
import { ViewAllLink } from '../../../shared/components/view-all-link/view-all-link';
import { captureFlip } from '../../../shared/utils/flip.util';
import { ProjectOrganizationService } from '../../projects/project-organization/services/project-organization.service';
import { reorderPayload } from '../../projects/project-organization/utils/reorder-projects.util';
import { splitProjects } from '../../projects/project-organization/utils/split-projects.util';
import { ProjectsStore } from '../../projects/shared/state/projects.store';
import { SettingsStore } from '../../settings/state/settings.store';
import {
  DASHBOARD_PROJECT_SORT_FIELDS,
  type DashboardProjectSort,
} from '../../settings/types/user-settings.types';
import {
  SortMenu,
  type SortChange,
  type SortOption,
} from '../../tasks/task-organization/components/sort-menu/sort-menu';
import { DashboardStore } from '../dashboard.store';
import { ProjectIcon } from '../../projects/shared/components/project-icon/project-icon';
import { sortDashboardProjects } from './sort-dashboard-projects.util';

const SORT_OPTIONS: readonly SortOption[] = DASHBOARD_PROJECT_SORT_FIELDS;

/**
 * The dashboard's projects: only the ones starred as favorites, in the order the user picks.
 * The order is saved with the user's settings; changing it animates the rows into place.
 */
@Component({
  selector: 'app-project-list',
  imports: [ViewAllLink, RouterLink, SortMenu, CdkDropList, CdkDrag, CdkDragHandle, ProjectIcon],
  template: `
    <section class="card" aria-labelledby="projects-heading">
      <header class="head">
        <h2 id="projects-heading">Favorite projects</h2>
        @if (favorites().length > 1) {
          <app-sort-menu
            class="sort"
            label="Sort favorite projects"
            [compact]="true"
            [options]="sortOptions"
            [value]="sortField()"
            [direction]="sortDirection()"
            (changed)="setSort($event)"
          />
        }
      </header>

      @if (sort() === 'custom' && favorites().length > 1) {
        <p class="reorder-hint">Drag or use Alt+Up/Down to reorder</p>
      }
      <ul
        #list
        class="list"
        tabindex="0"
        aria-label="Favorite projects"
        cdkDropList
        cdkDropListLockAxis="y"
        [cdkDropListDisabled]="reordering() || sort() !== 'custom'"
        (cdkDropListDropped)="dropped($event)"
      >
        @for (project of visibleProjects(); track project.projectId) {
          <li
            class="project"
            [attr.data-flip-key]="project.projectId"
            cdkDrag
            [cdkDragData]="project"
            [cdkDragDisabled]="reordering() || sort() !== 'custom'"
            (keydown.alt.arrowup)="moveByKey($event, $index, $index - 1)"
            (keydown.alt.arrowdown)="moveByKey($event, $index, $index + 1)"
          >
            @if (sort() === 'custom') {
              <span
                class="handle hover-handle"
                cdkDragHandle
                aria-hidden="true"
                title="Drag to reorder"
              >
                <svg viewBox="0 0 24 24">
                  <circle cx="9" cy="6" r="1.5" />
                  <circle cx="15" cy="6" r="1.5" />
                  <circle cx="9" cy="12" r="1.5" />
                  <circle cx="15" cy="12" r="1.5" />
                  <circle cx="9" cy="18" r="1.5" />
                  <circle cx="15" cy="18" r="1.5" />
                </svg>
              </span>
            } @else {
              <span class="handle-space" aria-hidden="true"></span>
            }
            <button
              type="button"
              class="row"
              [class.active]="store.filter().projectId === project.projectId"
              [attr.aria-pressed]="store.filter().projectId === project.projectId"
              [attr.aria-keyshortcuts]="sort() === 'custom' ? 'Alt+ArrowUp Alt+ArrowDown' : null"
              (click)="toggle(project.projectId)"
            >
              <app-project-icon
                class="project-icon"
                [icon]="project.icon"
                [color]="project.color"
              />
              <span class="name">{{ project.name }}</span>
              <span class="count">{{ store.projectCounts().get(project.projectId) ?? 0 }}</span>
            </button>
          </li>
        } @empty {
          <li class="empty">
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M8 1.8l1.9 3.9 4.3.6-3.1 3 .7 4.3L8 11.6l-3.8 2 .7-4.3-3.1-3 4.3-.6z" />
            </svg>
            <span>
              Star a project to pin it here.
              <a routerLink="/home" [queryParams]="{ tab: 'projects' }">Go to Projects</a>
            </span>
          </li>
        }
      </ul>
      <app-view-all-link
        [total]="favorites().length"
        [shown]="visibleProjects().length"
        link="/home"
        [queryParams]="{ tab: 'projects' }"
        noun="favorite projects"
      />
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    .head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      margin-bottom: 0.625rem;
    }
    .sort {
      flex: none;
    }
    h2 {
      margin: 0;
      font-size: var(--text-xs);
      font-weight: 600;
    }
    .reorder-hint {
      margin: -0.375rem 0 0.5rem;
      color: var(--ink-muted);
      font-size: var(--text-xs);
    }
    /* A fixed maximum height: a long list scrolls inside the card. */
    .list {
      display: grid;
      gap: 0.125rem;
      max-height: 16rem;
      margin: 0;
      padding: 0;
      overflow-y: auto;
      overscroll-behavior: contain;
      list-style: none;
      &:focus-visible {
        outline: 2px solid var(--theme-primary);
        outline-offset: 2px;
      }
    }
    .project {
      display: flex;
      align-items: center;
      gap: 0.25rem;
      min-width: 0;
    }
    .row {
      display: flex;
      width: 100%;
      align-items: center;
      gap: 0.5rem;
      min-width: 0;
      padding: 0.375rem 0.5rem;
      border: 0;
      border-radius: 0.375rem;
      background: none;
      color: inherit;
      font: inherit;
      font-size: var(--text-sm);
      font-weight: 400;
      flex: 1;
      text-align: left;
      cursor: pointer;
      transition: background-color var(--duration-fast) var(--ease-out);
      &:hover {
        background: var(--hover-bg);
      }
      &.active {
        background: var(--active-bg);
        color: var(--ink);
        font-weight: 500;
      }
    }
    .handle-space,
    .handle {
      display: grid;
      width: 1rem;
      height: 1.75rem;
      flex: 0 0 1rem;
      place-items: center;
    }
    .handle {
      border-radius: 0.25rem;
      color: var(--ink-muted);
      cursor: grab;
      touch-action: none;
      opacity: 0;
      svg {
        width: 0.875rem;
        height: 0.875rem;
        fill: currentColor;
      }
      &:hover {
        background: var(--hover-bg);
      }
    }
    .project:hover .handle,
    .project:focus-within .handle {
      opacity: 1;
    }
    /* The project's icon, drawn in its color. */
    .project-icon {
      margin: 0 0.125rem;
    }
    .name {
      flex: 1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .count {
      color: var(--ink-muted);
      font-weight: 600;
    }
    .empty {
      display: flex;
      align-items: flex-start;
      gap: 0.5rem;
      margin: 0.25rem 0 0;
      padding: 0.625rem 0.5rem;
      border-radius: 0.375rem;
      background: var(--hover-bg);
      color: var(--ink-muted);
      font-size: var(--text-xs);
      line-height: 1.4;
      svg {
        width: 0.875rem;
        height: 0.875rem;
        flex: none;
        margin-top: 0.0625rem;
        fill: none;
        stroke: currentColor;
        stroke-width: 1.3;
        stroke-linejoin: round;
      }
      a {
        color: var(--theme-primary);
        font-weight: 600;
      }
    }
    button:focus-visible {
      outline: 2px solid var(--theme-primary);
      outline-offset: 1px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectList {
  protected readonly store = inject(DashboardStore);
  private readonly projects = inject(ProjectsStore);
  private readonly organization = inject(ProjectOrganizationService);
  private readonly settings = inject(SettingsStore);
  private readonly toast = inject(ToastService);
  private readonly injector = inject(Injector);
  private readonly list = viewChild<ElementRef<HTMLElement>>('list');

  protected readonly sortOptions = SORT_OPTIONS;
  /** The order just picked, shown at once while it saves; then the saved one. */
  private readonly pendingSort = signal<DashboardProjectSort | null>(null);
  protected readonly sort = computed(
    () => this.pendingSort() ?? this.settings.dashboardProjectSort(),
  );
  protected readonly reordering = signal(false);
  protected readonly sortField = computed(() => {
    const sort = this.sort();
    if (sort === 'custom') return 'custom';
    if (sort.startsWith('name-')) return 'name';
    if (sort.startsWith('recent')) return 'recent';
    return 'createdAt';
  });
  protected readonly sortDirection = computed(() => {
    const sort = this.sort();
    if (sort === 'custom') return 'asc';
    return sort === 'name-asc' || sort === 'recent-asc' || sort === 'created-asc' ? 'asc' : 'desc';
  });

  /** Starred, active projects; the Inbox can't be starred. */
  protected readonly favorites = computed(() =>
    sortDashboardProjects(
      this.projects.active().filter((p) => p.isFavorite && !p.isInbox),
      this.sort(),
    ),
  );
  /** Capped at the user's "projects in the dashboard list" setting. */
  protected readonly visibleProjects = computed(() =>
    this.favorites().slice(0, this.settings.projectLimit()),
  );

  protected toggle(projectId: number): void {
    this.store.filter.update((filter) => (filter.projectId === projectId ? {} : { projectId }));
  }

  protected setSort({ value, direction }: SortChange): void {
    const next = dashboardSort(value, direction);
    if (!next || next === this.sort()) return;
    const previous = this.sort();
    this.animate(() => this.pendingSort.set(next));
    this.settings.save({ dashboardProjectSort: next }).subscribe({
      next: () => {
        this.pendingSort.set(null);
        const label = this.sortOptions.find((option) => option.value === value)?.label;
        if (label) this.toast.neutral(`Favorite projects sorted by ${label.toLowerCase()}`);
      },
      error: () => {
        this.animate(() => this.pendingSort.set(previous));
        this.toast.error("Couldn't save the project order. Please try again.");
      },
    });
  }

  protected dropped(event: CdkDragDrop<unknown>): void {
    this.move(event.previousIndex, event.currentIndex);
  }

  protected moveByKey(event: Event, from: number, to: number): void {
    event.preventDefault();
    this.move(from, to);
  }

  private move(from: number, to: number): void {
    if (this.reordering() || this.sort() !== 'custom') return;
    const payload = reorderPayload(splitProjects(this.projects.projects()), 'favorites', from, to);
    if (!payload) return;

    this.animate(() => {
      this.reordering.set(true);
      this.organization
        .reorder(payload)
        .pipe(finalize(() => this.reordering.set(false)))
        .subscribe({
          error: () => this.toast.error("Couldn't save the project order. Please try again."),
        });
    });
  }

  /** Applies an order change and slides the rows to their new places. */
  private animate(change: () => void): void {
    const play = captureFlip(this.list()?.nativeElement);
    change();
    afterNextRender(play, { injector: this.injector });
  }
}

function dashboardSort(value: string, direction: 'asc' | 'desc'): DashboardProjectSort | null {
  switch (value) {
    case 'custom':
      return 'custom';
    case 'name':
      return direction === 'asc' ? 'name-asc' : 'name-desc';
    case 'recent':
      return direction === 'asc' ? 'recent-asc' : 'recent';
    case 'createdAt':
      return direction === 'asc' ? 'created-asc' : 'created-desc';
    default:
      return null;
  }
}
