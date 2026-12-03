import {
  CdkDrag,
  CdkDragHandle,
  CdkDropList,
  moveItemInArray,
  type CdkDragDrop,
} from '@angular/cdk/drag-drop';
import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, finalize, map, startWith } from 'rxjs';
import { ProjectService } from '../../../features/projects/project-crud/services/project.service';
import { mapProjectError } from '../../../features/projects/project-crud/mappers/project-error.mapper';
import { ProjectsStore } from '../../../features/projects/shared/state/projects.store';
import { TasksStore } from '../../../features/tasks/shared/state/tasks.store';
import type { ChoiceOption } from '../../../features/tasks/task-organization/components/choice-menu/choice-menu';
import { SortMenu } from '../../../features/tasks/task-organization/components/sort-menu/sort-menu';
import { MiniCalendar } from '../../../features/home/sidebar/mini-calendar';
import { DashboardStore } from '../../../features/home/dashboard.store';
import {
  NavigationSidebarState,
  type SidebarSection,
  type SidebarSort,
} from './navigation-sidebar-state';

const SORT_OPTIONS: readonly ChoiceOption[] = [
  { value: 'custom', label: 'Custom' },
  { value: 'alphabetical', label: 'Alphabetical' },
  { value: 'recently-accessed', label: 'Recently accessed' },
];

@Component({
  selector: 'app-navigation-sidebar',
  providers: [DashboardStore],
  imports: [
    RouterLink,
    NgTemplateOutlet,
    CdkDropList,
    CdkDrag,
    CdkDragHandle,
    SortMenu,
    MiniCalendar,
  ],
  template: `
    <aside
      class="sidebar"
      [class.collapsed]="sidebarState.collapsed()"
      aria-label="Main navigation"
    >
      <button
        type="button"
        class="collapse-toggle"
        [attr.aria-expanded]="!sidebarState.collapsed()"
        [attr.aria-label]="sidebarState.collapsed() ? 'Expand sidebar' : 'Collapse sidebar'"
        [title]="sidebarState.collapsed() ? 'Expand sidebar' : 'Collapse sidebar'"
        (click)="sidebarState.toggle()"
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          @if (sidebarState.collapsed()) {
            <path d="m6 3 5 5-5 5" />
          } @else {
            <path d="m10 3-5 5 5 5" />
          }
        </svg>
      </button>
      <nav [hidden]="sidebarState.collapsed()">
        <div class="section-heading">
          <button
            type="button"
            class="group-toggle"
            [attr.aria-expanded]="sidebarState.expandedSections().main"
            (click)="sidebarState.toggleSection('main')"
          >
            <svg class="chevron" viewBox="0 0 16 16" aria-hidden="true">
              <path d="m4 6 4 4 4-4" />
            </svg>
            <h2>Main</h2>
          </button>
          <app-sort-menu
            class="sort-controls"
            label="Sort Main"
            [compact]="true"
            [directional]="false"
            [options]="sortOptions"
            [value]="sortMode('main')"
            (changed)="setSortMode('main', $event.value)"
          />
        </div>
        @if (sidebarState.expandedSections().main) {
          <div
            class="nav-list"
            data-section="main"
            cdkDropList
            cdkDropListLockAxis="y"
            [cdkDropListDisabled]="sortMode('main') !== 'custom'"
            (cdkDropListDropped)="dropItems('main', $event)"
          >
            @for (item of mainItems(); track item.id) {
              <div
                class="nav-row"
                cdkDrag
                [cdkDragData]="item.id"
                [cdkDragDisabled]="sortMode('main') !== 'custom'"
                (keydown.alt.arrowup)="moveByKey($event, 'main', $index, $index - 1)"
                (keydown.alt.arrowdown)="moveByKey($event, 'main', $index, $index + 1)"
              >
                <a
                  [routerLink]="item.path"
                  [queryParams]="item.query"
                  [class.active]="activeSection() === item.id"
                  [attr.aria-current]="activeSection() === item.id ? 'page' : null"
                  [attr.aria-keyshortcuts]="
                    sortMode('main') === 'custom' ? 'Alt+ArrowUp Alt+ArrowDown' : null
                  "
                  (click)="markAccessed('main', item.id)"
                >
                  <ng-container
                    *ngTemplateOutlet="navIcon; context: { icon: item.icon }"
                  ></ng-container>
                  <span>{{ item.label }}</span>
                </a>
                @if (sortMode('main') === 'custom') {
                  <span
                    class="drag-handle"
                    cdkDragHandle
                    aria-hidden="true"
                    title="Drag to reorder"
                  >
                    <ng-container *ngTemplateOutlet="dragIcon"></ng-container>
                  </span>
                }
              </div>
            }
          </div>
        }

        <div class="section-heading">
          <button
            type="button"
            class="group-toggle"
            [attr.aria-expanded]="sidebarState.expandedSections().filters"
            (click)="sidebarState.toggleSection('filters')"
          >
            <svg class="chevron" viewBox="0 0 16 16" aria-hidden="true">
              <path d="m4 6 4 4 4-4" />
            </svg>
            <h2>Filters</h2>
          </button>
          <app-sort-menu
            class="sort-controls"
            label="Sort Filters"
            [compact]="true"
            [directional]="false"
            [options]="sortOptions"
            [value]="sortMode('filters')"
            (changed)="setSortMode('filters', $event.value)"
          />
        </div>
        @if (sidebarState.expandedSections().filters) {
          <div
            class="nav-list"
            data-section="filters"
            cdkDropList
            cdkDropListLockAxis="y"
            [cdkDropListDisabled]="sortMode('filters') !== 'custom'"
            (cdkDropListDropped)="dropItems('filters', $event)"
          >
            @for (item of filterItems(); track item.id) {
              <div
                class="nav-row"
                cdkDrag
                [cdkDragData]="item.id"
                [cdkDragDisabled]="sortMode('filters') !== 'custom'"
                (keydown.alt.arrowup)="moveByKey($event, 'filters', $index, $index - 1)"
                (keydown.alt.arrowdown)="moveByKey($event, 'filters', $index, $index + 1)"
              >
                <a
                  [routerLink]="item.path"
                  [class.active]="activeSection() === item.id"
                  [attr.aria-current]="activeSection() === item.id ? 'page' : null"
                  [attr.aria-keyshortcuts]="
                    sortMode('filters') === 'custom' ? 'Alt+ArrowUp Alt+ArrowDown' : null
                  "
                  (click)="markAccessed('filters', item.id)"
                >
                  <ng-container
                    *ngTemplateOutlet="navIcon; context: { icon: item.icon }"
                  ></ng-container>
                  <span>{{ item.label }}</span>
                </a>
                @if (sortMode('filters') === 'custom') {
                  <span
                    class="drag-handle"
                    cdkDragHandle
                    aria-hidden="true"
                    title="Drag to reorder"
                  >
                    <ng-container *ngTemplateOutlet="dragIcon"></ng-container>
                  </span>
                }
              </div>
            }
          </div>
        }

        <div class="section-heading favorites-heading">
          <button
            type="button"
            class="group-toggle"
            [attr.aria-expanded]="sidebarState.expandedSections().favorites"
            (click)="sidebarState.toggleSection('favorites')"
          >
            <svg class="chevron" viewBox="0 0 16 16" aria-hidden="true">
              <path d="m4 6 4 4 4-4" />
            </svg>
            <h2>Favorite projects</h2>
          </button>
          <app-sort-menu
            class="sort-controls"
            label="Sort Favorite projects"
            [compact]="true"
            [directional]="false"
            [options]="sortOptions"
            [value]="sortMode('favorites')"
            (changed)="setSortMode('favorites', $event.value)"
          />
        </div>
        @if (sidebarState.expandedSections().favorites) {
          @if (loadError(); as error) {
            <p class="error" role="alert">{{ error }}</p>
          } @else {
            <div
              class="nav-list"
              data-section="favorites"
              cdkDropList
              cdkDropListLockAxis="y"
              [cdkDropListDisabled]="sortMode('favorites') !== 'custom'"
              (cdkDropListDropped)="dropItems('favorites', $event)"
            >
              @for (project of orderedFavorites(); track project.projectId; let index = $index) {
                <div
                  class="nav-row"
                  cdkDrag
                  [cdkDragData]="project.projectId"
                  [cdkDragDisabled]="sortMode('favorites') !== 'custom'"
                  (keydown.alt.arrowup)="moveByKey($event, 'favorites', index, index - 1)"
                  (keydown.alt.arrowdown)="moveByKey($event, 'favorites', index, index + 1)"
                >
                  <a
                    class="favorite"
                    [routerLink]="['/home']"
                    [queryParams]="{ tab: 'tasks', project: project.projectId }"
                    [class.active]="favoriteIsActive(project.projectId)"
                    [attr.aria-current]="favoriteIsActive(project.projectId) ? 'page' : null"
                    [attr.aria-keyshortcuts]="
                      sortMode('favorites') === 'custom' ? 'Alt+ArrowUp Alt+ArrowDown' : null
                    "
                    (click)="markFavoriteAccessed(project.projectId)"
                  >
                    <span class="dot" [style.background]="project.color ?? null"></span>
                    <span>{{ project.name }}</span>
                  </a>
                  @if (sortMode('favorites') === 'custom') {
                    <span
                      class="drag-handle"
                      cdkDragHandle
                      aria-hidden="true"
                      title="Drag to reorder"
                    >
                      <ng-container *ngTemplateOutlet="dragIcon"></ng-container>
                    </span>
                  }
                </div>
              } @empty {
                <p class="empty">Star a project to pin it here.</p>
              }
            </div>
          }
        }

        <!-- Below Favorite projects, with room between them. -->
        <app-mini-calendar
          class="sidebar-calendar"
          (dateSelected)="openTasksForDate($event)"
          (addTask)="addTaskForDate($event)"
        />
      </nav>
    </aside>
    <ng-template #navIcon let-icon="icon">
      <svg class="nav-icon" viewBox="0 0 20 20" aria-hidden="true">
        @switch (icon) {
          @case ('inbox') {
            <path d="M3 5h14l1 10H2L3 5Z" />
            <path d="M2.5 11h4l1.5 2h4l1.5-2h4" />
          }
          @case ('tasks') {
            <path d="m4 5 1.5 1.5L8 4m-4 6 1.5 1.5L8 9m-4 6 1.5 1.5L8 14m3-8h5m-5 5h5m-5 5h5" />
          }
          @case ('projects') {
            <path
              d="M2.5 6a2 2 0 0 1 2-2h4l2 2h5a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2V6Z"
            />
          }
          @case ('priorities') {
            <path d="M4 17V3m1 1h10l-2 3 2 3H5" />
          }
          @case ('labels') {
            <path d="M3 4h7l7 7-6 6-8-8V4Z" />
            <circle cx="7" cy="8" r="1" />
          }
          @case ('statuses') {
            <rect x="3" y="3" width="14" height="14" rx="2" />
            <path d="M7 7h6m-6 3h6m-6 3h3" />
          }
        }
      </svg>
    </ng-template>
    <ng-template #dragIcon>
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="5" cy="4" r="1" />
        <circle cx="11" cy="4" r="1" />
        <circle cx="5" cy="8" r="1" />
        <circle cx="11" cy="8" r="1" />
        <circle cx="5" cy="12" r="1" />
        <circle cx="11" cy="12" r="1" />
      </svg>
    </ng-template>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    .sidebar {
      position: sticky;
      top: 0;
      display: flex;
      height: 100dvh;
      flex-direction: column;
      overflow-y: auto;
      padding: 1.25rem 0.75rem;
      border-right: 1px solid var(--divider);
      background: var(--theme-surface);
    }
    .sidebar.collapsed {
      align-items: center;
      padding-inline: 0.5rem;
    }
    .collapse-toggle {
      display: grid;
      flex: 0 0 auto;
      place-items: center;
      width: 2rem;
      height: 2rem;
      margin: 0 0 0.5rem auto;
      padding: 0;
      border: 0;
      border-radius: 0.375rem;
      background: transparent;
      color: var(--ink-muted);
      cursor: pointer;
      &:hover {
        background: var(--hover-bg);
        color: var(--ink);
      }
      &:focus-visible {
        outline: 2px solid var(--theme-primary);
        outline-offset: 1px;
      }
      svg {
        width: 1rem;
        height: 1rem;
        fill: none;
        stroke: currentColor;
        stroke-linecap: round;
        stroke-linejoin: round;
        stroke-width: 1.5;
      }
    }
    .sidebar.collapsed .collapse-toggle {
      margin-inline: 0;
    }
    nav {
      display: flex;
      flex-direction: column;
      gap: 0.125rem;
    }
    nav[hidden] {
      display: none;
    }
    h2 {
      margin: 0.875rem 0 0.25rem;
      padding: 0 0.625rem;
      color: var(--ink-muted);
      font-size: var(--text-xs);
      font-weight: 600;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    h2:first-child {
      margin-top: 0;
    }
    .section-heading {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.25rem;
      min-height: 1.75rem;
      margin: 0.875rem 0 0.25rem;
      padding: 0 0.25rem 0 0.625rem;
      &:first-child {
        margin-top: 0;
      }
    }
    .group-toggle {
      display: flex;
      min-width: 0;
      align-items: center;
      gap: 0.25rem;
      padding: 0;
      border: 0;
      background: transparent;
      color: inherit;
      cursor: pointer;
      h2 {
        margin: 0;
        padding: 0;
        color: var(--ink-muted);
        font-size: var(--text-xs);
        font-weight: 600;
        letter-spacing: 0.04em;
        text-transform: uppercase;
      }
      &:hover h2 {
        color: var(--ink);
      }
      &:focus-visible {
        outline: 2px solid var(--theme-primary);
        outline-offset: 2px;
      }
    }
    .chevron {
      width: 0.75rem;
      height: 0.75rem;
      flex: 0 0 auto;
      fill: none;
      stroke: var(--ink-muted);
      stroke-linecap: round;
      stroke-linejoin: round;
      stroke-width: 1.5;
      transition: transform var(--duration-fast) var(--ease-out);
    }
    .group-toggle[aria-expanded='false'] .chevron {
      transform: rotate(-90deg);
    }
    .sort-controls {
      display: flex;
      opacity: 0;
      transition: opacity var(--duration-fast) var(--ease-out);
      .section-heading:hover &,
      .section-heading:focus-within & {
        opacity: 1;
      }
    }
    a {
      display: flex;
      min-height: 2rem;
      align-items: center;
      gap: 0.5rem;
      padding: 0.375rem 0.625rem;
      border-radius: 0.375rem;
      color: var(--ink);
      font-size: var(--text-sm);
      text-decoration: none;
      &:hover,
      &.active {
        background: var(--active-bg);
      }
      &:focus-visible {
        outline: 2px solid var(--theme-primary);
        outline-offset: 1px;
      }
    }
    .nav-list {
      display: flex;
      flex-direction: column;
      gap: 0.125rem;
    }
    .nav-row {
      display: flex;
      min-width: 0;
      align-items: center;
      > a {
        flex: 1;
        min-width: 0;
      }
    }
    .drag-handle {
      flex: 0 0 1.5rem;
      color: var(--ink-muted);
      cursor: grab;
      opacity: 0;
      .nav-row:hover &,
      .nav-row:focus-within & {
        opacity: 1;
      }
      svg {
        width: 0.875rem;
        height: 0.875rem;
        fill: currentColor;
      }
    }
    .nav-icon {
      width: 1rem;
      height: 1rem;
      flex: 0 0 auto;
      fill: none;
      stroke: currentColor;
      stroke-linecap: round;
      stroke-linejoin: round;
      stroke-width: 1.5;
    }
    .favorites-heading {
      margin-top: 1rem;
    }
    .sidebar-calendar {
      display: block;
      margin-top: 1.5rem;
    }
    .favorite {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .dot {
      width: 0.5rem;
      height: 0.5rem;
      flex: 0 0 auto;
      border-radius: 50%;
      background: var(--ink-muted);
    }
    .empty,
    .error {
      margin: 0.25rem 0.625rem;
      color: var(--ink-muted);
      font-size: var(--text-xs);
      line-height: 1.4;
    }
    .error {
      color: var(--error);
    }
    @media (max-width: 760px) {
      .sidebar {
        position: relative;
        height: auto;
        max-height: 40dvh;
        border-right: 0;
        border-bottom: 1px solid var(--divider);
      }
      .sidebar.collapsed {
        height: auto;
        max-height: none;
        align-items: flex-start;
      }
      .sidebar.collapsed .collapse-toggle {
        margin-left: 0;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NavigationSidebar {
  protected readonly sortOptions = SORT_OPTIONS;

  private readonly router = inject(Router);
  private readonly tasksStore = inject(TasksStore);
  protected readonly sidebarState = inject(NavigationSidebarState);
  protected readonly projects = inject(ProjectsStore);
  private readonly projectService = inject(ProjectService);
  private readonly projectLoadError = signal<string | null>(null);
  private projectLoadStarted = false;
  private readonly mainNavigationItems = [
    { id: 'inbox', label: 'Inbox', icon: 'inbox', path: ['/home'], query: { tab: 'inbox' } },
    { id: 'tasks', label: 'Tasks', icon: 'tasks', path: ['/home'], query: { tab: 'tasks' } },
    {
      id: 'projects',
      label: 'Projects',
      icon: 'projects',
      path: ['/home'],
      query: { tab: 'projects' },
    },
  ] as const;
  private readonly filterNavigationItems = [
    { id: 'priorities', label: 'Priorities', icon: 'priorities', path: ['/priorities'] },
    { id: 'labels', label: 'Labels', icon: 'labels', path: ['/labels'] },
    { id: 'statuses', label: 'Statuses', icon: 'statuses', path: ['/statuses'] },
  ] as const;

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => this.router.url),
      startWith(this.router.url),
    ),
    { initialValue: this.router.url },
  );
  protected readonly favorites = computed(() =>
    this.projects.active().filter((project) => project.isFavorite && !project.isInbox),
  );
  protected readonly orderedFavorites = computed(() => {
    const mode = this.sidebarState.sortModes().favorites;
    const sorted = [...this.favorites()].sort((left, right) => {
      if (mode === 'alphabetical') return left.name.localeCompare(right.name);
      if (mode === 'recently-accessed') {
        const leftAccess = this.lastProjectAccess(left.projectId, left.lastAccessedAt);
        const rightAccess = this.lastProjectAccess(right.projectId, right.lastAccessedAt);
        return rightAccess - leftAccess || left.sortOrder - right.sortOrder;
      }
      return left.sortOrder - right.sortOrder;
    });
    return mode === 'custom'
      ? this.applyCustomOrder('favorites', sorted, (project) => String(project.projectId))
      : sorted;
  });
  protected readonly mainItems = computed(() =>
    this.orderedItems('main', this.mainNavigationItems),
  );
  protected readonly filterItems = computed(() =>
    this.orderedItems('filters', this.filterNavigationItems),
  );
  protected readonly loadError = computed(() => this.projectLoadError() ?? this.projects.error());
  protected readonly activeSection = computed(() => {
    const tree = this.router.parseUrl(this.url());
    const path = tree.root.children['primary']?.segments.map((segment) => segment.path) ?? [];
    if (path[0] === 'priorities' || path[0] === 'labels' || path[0] === 'statuses') {
      return path[0];
    }
    if (path[0] === 'settings') return path[1] ?? 'profile';
    if (path[0] !== 'home') return '';
    const section = tree.queryParams['tab'];
    const sections = ['inbox', 'tasks', 'projects'];
    return typeof section === 'string' && sections.includes(section) ? section : 'inbox';
  });

  constructor() {
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        const path = this.router.parseUrl(this.router.url).root.children['primary']?.segments[0]
          ?.path;
        if (path === 'home' || this.projects.loaded() || this.projectLoadStarted) return;

        this.projectLoadStarted = true;
        this.projectService
          .refresh()
          .pipe(finalize(() => (this.projectLoadStarted = false)))
          .subscribe({
            error: (error: unknown) => this.projectLoadError.set(mapProjectError(error).message),
          });
      });
  }

  protected sortMode(section: SidebarSection): SidebarSort {
    return this.sidebarState.sortModes()[section];
  }

  protected setSortMode(section: SidebarSection, mode: string): void {
    if (mode === 'custom' || mode === 'alphabetical' || mode === 'recently-accessed') {
      this.sidebarState.setSortMode(section, mode);
    }
  }

  protected markAccessed(section: SidebarSection, id: string): void {
    this.sidebarState.markAccessed(`${section}:${id}`);
  }

  protected markFavoriteAccessed(projectId: number): void {
    this.markAccessed('favorites', String(projectId));
  }

  protected openTasksForDate(date: string): void {
    void this.router.navigate(['/home'], {
      queryParams: { tab: 'tasks', due: 'custom', dueFrom: date, dueTo: date },
    });
  }

  protected async addTaskForDate(date: string): Promise<void> {
    const navigated = await this.router.navigate(['/home'], {
      queryParams: { tab: 'tasks', due: 'custom', dueFrom: date, dueTo: date },
    });
    if (navigated) this.tasksStore.creating.set({ projectId: null, dueDate: date });
  }

  private orderedItems<T extends { id: string; label: string }>(
    section: SidebarSection,
    items: readonly T[],
  ): T[] {
    const mode = this.sidebarState.sortModes()[section];
    if (mode === 'custom') return this.applyCustomOrder(section, items, (item) => item.id);
    if (mode === 'alphabetical') return [...items].sort((a, b) => a.label.localeCompare(b.label));
    const recent = this.sidebarState.recentNavigation();
    return [...items].sort(
      (a, b) =>
        (recent.get(`${section}:${b.id}`) ?? 0) - (recent.get(`${section}:${a.id}`) ?? 0) ||
        items.indexOf(a) - items.indexOf(b),
    );
  }

  private applyCustomOrder<T>(
    section: SidebarSection,
    items: readonly T[],
    getId: (item: T) => string,
  ): T[] {
    const order = this.sidebarState.customOrders()[section];
    if (!order.length) return [...items];

    const ranks = new Map(order.map((id, index) => [id, index]));
    return [...items].sort(
      (left, right) =>
        (ranks.get(getId(left)) ?? Number.MAX_SAFE_INTEGER) -
          (ranks.get(getId(right)) ?? Number.MAX_SAFE_INTEGER) ||
        items.indexOf(left) - items.indexOf(right),
    );
  }

  protected dropItems(section: SidebarSection, event: CdkDragDrop<unknown>): void {
    this.reorderItems(section, event.previousIndex, event.currentIndex);
  }

  protected moveByKey(
    event: Event,
    section: SidebarSection,
    previousIndex: number,
    currentIndex: number,
  ): void {
    if (this.sortMode(section) !== 'custom') return;
    event.preventDefault();
    if (currentIndex < 0) return;
    this.reorderItems(section, previousIndex, currentIndex);
  }

  private reorderItems(section: SidebarSection, previousIndex: number, currentIndex: number): void {
    if (this.sortMode(section) !== 'custom' || previousIndex === currentIndex) return;
    const itemIds = this.itemIds(section);
    if (previousIndex < 0 || currentIndex >= itemIds.length) return;
    moveItemInArray(itemIds, previousIndex, currentIndex);
    this.sidebarState.setCustomOrder(section, itemIds);
  }

  private itemIds(section: SidebarSection): string[] {
    switch (section) {
      case 'main':
        return this.mainItems().map((item) => item.id);
      case 'filters':
        return this.filterItems().map((item) => item.id);
      case 'favorites':
        return this.orderedFavorites().map((project) => String(project.projectId));
    }
  }

  private lastProjectAccess(projectId: number, lastAccessedAt?: string | null): number {
    const fromProject = lastAccessedAt ? Date.parse(lastAccessedAt) : 0;
    return Math.max(
      Number.isFinite(fromProject) ? fromProject : 0,
      this.sidebarState.recentNavigation().get(`favorites:${projectId}`) ?? 0,
    );
  }

  protected favoriteIsActive(projectId: number): boolean {
    const tree = this.router.parseUrl(this.url());
    return this.activeSection() === 'tasks' && Number(tree.queryParams['project']) === projectId;
  }
}
