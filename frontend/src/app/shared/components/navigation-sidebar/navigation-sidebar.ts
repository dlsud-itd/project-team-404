import {
  CdkDrag,
  CdkDragHandle,
  CdkDropList,
  moveItemInArray,
  type CdkDragDrop,
} from '@angular/cdk/drag-drop';
import { CdkContextMenuTrigger, CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, finalize, map, startWith } from 'rxjs';
import { ProjectService } from '../../../features/projects/project-crud/services/project.service';
import { mapProjectError } from '../../../features/projects/project-crud/mappers/project-error.mapper';
import { ProjectsStore } from '../../../features/projects/shared/state/projects.store';
import { ProjectOrganizationService } from '../../../features/projects/project-organization/services/project-organization.service';
import type { Project } from '../../../features/projects/shared/types/project.types';
import { settingsSaveError } from '../../../features/settings/services/settings.service';
import { SettingsStore } from '../../../features/settings/state/settings.store';
import { ModalUrlService } from '../../services/modal-url.service';
import { ToastService } from '../../services/toast.service';
import { ConfirmDialog } from '../../../features/archive/components/confirm-dialog/confirm-dialog';
import { ArchiveUndoService } from '../../../features/archive/services/archive-undo.service';
import { TasksStore } from '../../../features/tasks/shared/state/tasks.store';
import { TaskService } from '../../../features/tasks/task-crud/services/task.service';
import type { ChoiceOption } from '../../../features/tasks/task-organization/components/choice-menu/choice-menu';
import { SortMenu } from '../../../features/tasks/task-organization/components/sort-menu/sort-menu';
import { DayTasksDialog } from '../../../features/home/sidebar/day-tasks-dialog';
import { MiniCalendar } from '../../../features/home/sidebar/mini-calendar';
import { FavoritesMoreHint } from './favorites-more-hint';
import { ProjectIcon } from '../../../features/projects/shared/components/project-icon/project-icon';
import { NewProjectDialog } from '../../../features/projects/project-crud/components/new-project-dialog/new-project-dialog';
import { DashboardStore } from '../../../features/home/dashboard.store';
import {
  NavigationSidebarState,
  isNarrowScreen,
  type SidebarSection,
  type SidebarSort,
} from './navigation-sidebar-state';

const SORT_OPTIONS: readonly ChoiceOption[] = [
  { value: 'custom', label: 'Custom' },
  { value: 'alphabetical', label: 'Alphabetical' },
  { value: 'recently-accessed', label: 'Recently accessed' },
];

const SHOWN_FAVORITES = 3;
const PEEK_OPEN_DELAY = 150;
const PEEK_CLOSE_DELAY = 250;

/** Hover-to-open only suits a mouse, on a screen wide enough for the side column. */
function canPeek(): boolean {
  return (
    typeof matchMedia === 'function' &&
    matchMedia('(hover: hover) and (pointer: fine) and (min-width: 761px)').matches
  );
}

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
    ConfirmDialog,
    DayTasksDialog,
    ProjectIcon,
    NewProjectDialog,
    CdkContextMenuTrigger,
    CdkMenu,
    CdkMenuItem,
    CdkMenuTrigger,
    FavoritesMoreHint,
  ],
  template: `
    @if (!sidebarState.collapsed()) {
      <!-- Narrow screens only (hidden otherwise): tapping beside the open drawer closes it. -->
      <div
        class="drawer-backdrop"
        aria-hidden="true"
        (click)="sidebarState.collapsed.set(true)"
      ></div>
    }
    <aside
      #aside
      class="sidebar"
      [class.collapsed]="sidebarState.collapsed()"
      [class.peek]="sidebarState.peeking()"
      aria-label="Main navigation"
      (mouseenter)="hoverIn()"
      (mouseleave)="hoverOut()"
      (keydown.escape)="closePeek()"
      (click)="pinOnLinkClick($event)"
    >
      <button
        type="button"
        class="collapse-toggle"
        [attr.aria-expanded]="!sidebarState.collapsed()"
        [attr.aria-label]="sidebarState.collapsed() ? 'Expand sidebar' : 'Collapse sidebar'"
        [title]="sidebarState.peeking() ? 'Keep the sidebar open' : ''"
        (click)="togglePinned()"
      >
        <!-- A panel icon: the left column is the sidebar, the arrow says which way it will move. -->
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <rect x="2.5" y="3.5" width="15" height="13" rx="2" />
          <path d="M7.5 3.5v13" />
          @if (sidebarState.collapsed()) {
            <path d="m11 8 2 2-2 2" />
          } @else {
            <path d="m13 8-2 2 2 2" />
          }
        </svg>
      </button>
      <nav [hidden]="sidebarState.collapsed() && !sidebarState.peeking()">
        <!-- Dashboard is pinned first: it is not part of the reorderable list below. -->
        <div class="nav-row pinned">
          <a
            routerLink="/dashboard"
            [class.active]="activeSection() === 'dashboard'"
            [attr.aria-current]="activeSection() === 'dashboard' ? 'page' : null"
          >
            <ng-container
              *ngTemplateOutlet="navIcon; context: { icon: 'dashboard' }"
            ></ng-container>
            <span>Dashboard</span>
          </a>
        </div>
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
                [class.active]="mainItemIsActive(item.id)"
                [attr.aria-current]="mainItemIsActive(item.id) ? 'page' : null"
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
              @if (item.id === 'projects') {
                <button
                  type="button"
                  class="row-action"
                  aria-label="New project"
                  [disabled]="projects.atProjectLimit()"
                  (click)="projects.creating.set(true)"
                >
                  <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3.5v9M3.5 8h9" /></svg>
                </button>
              }
              @if (item.id === 'tasks' || item.id === 'inbox') {
                <!-- Inbox adds to the Inbox; Tasks adds to the project on screen, if any. -->
                <button
                  type="button"
                  class="row-action"
                  [attr.aria-label]="item.id === 'inbox' ? 'New task in Inbox' : 'New task'"
                  (click)="
                    tasksStore.creating.set({
                      projectId: item.id === 'tasks' ? openProjectId() : null,
                    })
                  "
                >
                  <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3.5v9M3.5 8h9" /></svg>
                </button>
              }
              @if (sortMode('main') === 'custom') {
                <span class="drag-handle" cdkDragHandle aria-hidden="true">
                  <ng-container *ngTemplateOutlet="dragIcon"></ng-container>
                </span>
              }
            </div>
          }
        </div>

        <!-- Less-used destinations open in a menu to keep the sidebar compact. -->
        <button
          type="button"
          class="more-toggle"
          [cdkMenuTriggerFor]="moreMenu"
          [class.has-active]="filterActive()"
        >
          <ng-container *ngTemplateOutlet="navIcon; context: { icon: 'more' }"></ng-container>
          <span>More</span>
          <svg class="chevron" viewBox="0 0 16 16" aria-hidden="true">
            <path d="m6 4 4 4-4 4" />
          </svg>
        </button>

        <div class="section-heading">
          <button
            type="button"
            class="group-toggle"
            [attr.aria-expanded]="sidebarState.expandedSections().favorites"
            (click)="sidebarState.toggleSection('favorites')"
          >
            <svg class="chevron" viewBox="0 0 16 16" aria-hidden="true">
              <path d="m4 6 4 4 4-4" />
            </svg>
            <h2>Favorite Projects</h2>
          </button>
          <app-sort-menu
            class="sort-controls"
            label="Sort Favorite Projects"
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
              #favoritesList
              class="nav-list"
              data-section="favorites"
              [class.scrolls]="favoritesListHeight() !== null"
              (mouseenter)="sidebarState.favoritesHintSeen.set(true)"
              [style.max-height.px]="favoritesListHeight()"
              (scroll)="updateFavoritesMore($event.target)"
              cdkDropList
              cdkDropListLockAxis="y"
              [cdkDropListDisabled]="sortMode('favorites') !== 'custom'"
              (cdkDropListDropped)="dropItems('favorites', $event)"
            >
              @for (project of shownFavorites(); track project.projectId; let index = $index) {
                <div
                  class="nav-row"
                  cdkDrag
                  [cdkDragData]="project.projectId"
                  [cdkContextMenuTriggerFor]="favoriteMenu"
                  [cdkContextMenuTriggerData]="{ $implicit: project }"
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
                    <app-project-icon [icon]="project.icon" [color]="project.color" />
                    <span>{{ project.name }}</span>
                  </a>
                  @if (sortMode('favorites') === 'custom') {
                    <span class="drag-handle" cdkDragHandle aria-hidden="true">
                      <ng-container *ngTemplateOutlet="dragIcon"></ng-container>
                    </span>
                  }
                </div>
              } @empty {
                <p class="empty">Star a project to pin it here.</p>
              }
            </div>
            @if (showFavoritesHint()) {
              <app-favorites-more-hint
                (mouseenter)="sidebarState.favoritesHintSeen.set(true)"
                (pressed)="favoritesList.scrollBy({ top: favoriteRowStride(), behavior: 'smooth' })"
              />
            }
          }
        }

        <div class="calendar-block">
          <app-mini-calendar (dateSelected)="openDay($event)" (addTask)="addTaskForDate($event)" />
        </div>
        <a
          class="archive-link"
          routerLink="/archive"
          [class.active]="activeSection() === 'archive'"
          [attr.aria-current]="activeSection() === 'archive' ? 'page' : null"
          (click)="markAccessed('filters', 'archive')"
        >
          <ng-container *ngTemplateOutlet="navIcon; context: { icon: 'archive' }"></ng-container>
          <span>Archive</span>
        </a>
      </nav>
      @if (sidebarState.collapsed() && !sidebarState.peeking()) {
        <div class="rail" role="navigation" aria-label="Main navigation shortcuts">
          <a
            class="rail-link"
            routerLink="/dashboard"
            [class.active]="activeSection() === 'dashboard'"
            [attr.aria-current]="activeSection() === 'dashboard' ? 'page' : null"
            aria-label="Dashboard"
          >
            <ng-container
              *ngTemplateOutlet="navIcon; context: { icon: 'dashboard' }"
            ></ng-container>
          </a>
          @for (item of mainItems(); track item.id) {
            <a
              class="rail-link"
              [routerLink]="item.path"
              [queryParams]="item.query"
              [class.active]="activeSection() === item.id"
              [attr.aria-current]="activeSection() === item.id ? 'page' : null"
              [attr.aria-label]="item.label"
              (click)="markAccessed('main', item.id)"
            >
              <ng-container
                *ngTemplateOutlet="navIcon; context: { icon: item.icon }"
              ></ng-container>
            </a>
          }
          <span class="rail-divider" aria-hidden="true"></span>
          <button
            type="button"
            class="rail-link"
            [cdkMenuTriggerFor]="moreMenu"
            [class.active]="filterActive()"
            aria-label="More"
          >
            <ng-container *ngTemplateOutlet="navIcon; context: { icon: 'more' }"></ng-container>
          </button>
          @if (shownFavorites().length) {
            <span class="rail-divider" aria-hidden="true"></span>
            @for (project of shownFavorites(); track project.projectId) {
              <a
                class="rail-link"
                [routerLink]="['/home']"
                [queryParams]="{ tab: 'tasks', project: project.projectId }"
                [class.active]="favoriteIsActive(project.projectId)"
                [attr.aria-current]="favoriteIsActive(project.projectId) ? 'page' : null"
                [attr.aria-label]="project.name"
                (click)="markFavoriteAccessed(project.projectId)"
              >
                <app-project-icon [icon]="project.icon" [color]="project.color" />
              </a>
            }
          }
          <span class="rail-divider" aria-hidden="true"></span>
          <a
            class="rail-link"
            routerLink="/archive"
            [class.active]="activeSection() === 'archive'"
            [attr.aria-current]="activeSection() === 'archive' ? 'page' : null"
            aria-label="Archive"
            (click)="markAccessed('filters', 'archive')"
          >
            <ng-container *ngTemplateOutlet="navIcon; context: { icon: 'archive' }"></ng-container>
          </a>
        </div>
      }
    </aside>
    @if (dayOpen(); as day) {
      <app-day-tasks-dialog
        [date]="day"
        (addTask)="addTaskFromDay($event)"
        (viewAll)="viewAllFromDay($event)"
        (closed)="dayOpen.set(null)"
      />
    }
    @if (projects.creating() || projects.editing() !== null) {
      <app-new-project-dialog animate.leave="dialog-host-leave" />
    }
    <ng-template #navIcon let-icon="icon">
      <svg class="nav-icon" viewBox="0 0 20 20" aria-hidden="true">
        @switch (icon) {
          @case ('more') {
            <circle cx="5" cy="10" r="1.25" />
            <circle cx="10" cy="10" r="1.25" />
            <circle cx="15" cy="10" r="1.25" />
          }
          @case ('dashboard') {
            <path d="m2.5 9 7.5-6 7.5 6v8.5h-5v-5h-5v5h-5V9Z" />
          }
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
          @case ('archive') {
            <rect x="2.5" y="3.5" width="15" height="4" rx="1" />
            <path d="M4 7.5v8a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-8M8.5 11h3" />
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

    <!-- The More menu is portaled above the sidebar so it does not push the calendar down. -->
    <ng-template #moreMenu>
      <div
        class="more-menu"
        cdkMenu
        cdkDropList
        cdkDropListLockAxis="y"
        data-section="filters"
        aria-label="More navigation"
        [cdkDropListDisabled]="sortMode('filters') !== 'custom'"
        (cdkDropListDropped)="dropItems('filters', $event)"
        (click)="pinOnLinkClick($event)"
      >
        @for (item of filterItems(); track item.id; let index = $index) {
          <a
            class="more-item"
            cdkMenuItem
            cdkDrag
            [cdkDragData]="item.id"
            [cdkDragDisabled]="sortMode('filters') !== 'custom'"
            [routerLink]="item.path"
            [class.active]="mainItemIsActive(item.id)"
            [attr.aria-current]="mainItemIsActive(item.id) ? 'page' : null"
            [attr.aria-keyshortcuts]="
              sortMode('filters') === 'custom' ? 'Alt+ArrowUp Alt+ArrowDown' : null
            "
            (keydown.alt.arrowup)="moveByKey($event, 'filters', index, index - 1)"
            (keydown.alt.arrowdown)="moveByKey($event, 'filters', index, index + 1)"
            (click)="markAccessed('filters', item.id)"
          >
            <ng-container *ngTemplateOutlet="navIcon; context: { icon: item.icon }"></ng-container>
            <span>{{ item.label }}</span>
            @if (sortMode('filters') === 'custom') {
              <span class="drag-handle" cdkDragHandle aria-hidden="true">
                <ng-container *ngTemplateOutlet="dragIcon"></ng-container>
              </span>
            }
          </a>
        }
      </div>
    </ng-template>

    <ng-template #favoriteMenu let-project>
      <div class="project-menu" cdkMenu [attr.aria-label]="'Actions for ' + project.name">
        <button
          type="button"
          class="item"
          cdkMenuItem
          (cdkMenuItemTriggered)="editProject(project)"
        >
          Edit
        </button>
        <button
          type="button"
          class="item"
          cdkMenuItem
          [cdkMenuItemDisabled]="isDefaultProject(project)"
          (cdkMenuItemTriggered)="setDefaultProject(project)"
        >
          {{ isDefaultProject(project) ? 'Default project' : 'Set as default project' }}
        </button>
        <div class="separator" role="separator"></div>
        <button type="button" class="item" cdkMenuItem (cdkMenuItemTriggered)="unfavorite(project)">
          Remove from favorites
        </button>
        <button
          type="button"
          class="item"
          cdkMenuItem
          [cdkMenuItemDisabled]="isDefaultProject(project) || checkingArchive()"
          (cdkMenuItemTriggered)="archiveProject(project)"
        >
          Archive
        </button>
      </div>
    </ng-template>

    @if (archivingProject(); as target) {
      <app-confirm-dialog
        animate.leave="dialog-host-leave"
        [title]="'Archive “' + target.project.name + '”?'"
        confirmLabel="Archive"
        busyLabel="Archiving…"
        (confirmed)="confirmArchiveProject()"
        (cancelled)="cancelArchiveProject()"
      >
        Are you sure? There {{ target.unfinishedCount === 1 ? 'is' : 'are' }}
        <a
          class="unfinished-link"
          routerLink="/home"
          [queryParams]="{ tab: 'tasks', project: target.project.projectId }"
          (click)="cancelArchiveProject()"
          >{{
            target.unfinishedCount === 1
              ? '1 unfinished task'
              : target.unfinishedCount + ' unfinished tasks'
          }}</a
        >
        in this project. Archiving it will also archive its tasks.
      </app-confirm-dialog>
    }
  `,
  styles: `
    .project-menu {
      min-width: 13rem;
      padding: 0.25rem;
      border-radius: 0.5rem;
      background: var(--theme-surface);
      box-shadow: var(--elevation-2);
      .item {
        display: block;
        width: 100%;
        padding: 0.5rem 0.625rem;
        border: 0;
        border-radius: 0.25rem;
        background: none;
        color: var(--ink);
        font: inherit;
        text-align: left;
        cursor: pointer;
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
      .separator {
        height: 1px;
        margin: 0.25rem 0.375rem;
        background: var(--divider);
      }
    }
    a.unfinished-link {
      all: unset;
      color: var(--theme-primary);
      font-weight: 600;
      text-decoration: underline;
      cursor: pointer;

      &:hover {
        background: transparent;
        filter: brightness(1.15);
      }

      &:focus-visible {
        outline: 2px solid var(--theme-primary);
        outline-offset: 2px;
        border-radius: 2px;
      }
    }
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
      overflow: hidden;
      padding: 0.75rem 0.75rem 1.25rem;
      border-right: 1px solid var(--divider);
      background: var(--theme-surface);
    }
    .sidebar.collapsed {
      align-items: center;
      padding-inline: 0.5rem;
    }
    .collapse-toggle:focus-visible,
    a:focus-visible,
    .more-toggle:focus-visible,
    .row-action:focus-visible,
    .rail-link:focus-visible {
      outline: 2px solid var(--theme-primary);
      outline-offset: 1px;
    }
    .collapse-toggle {
      display: grid;
      flex: 0 0 auto;
      place-items: center;
      width: 2.25rem;
      height: 2.25rem;
      /* Lines its icon up with the nav icons below it. */
      margin: 0 0 0.75rem 0.0625rem;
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
      svg {
        width: 1.125rem;
        height: 1.125rem;
        fill: none;
        stroke: currentColor;
        stroke-linecap: round;
        stroke-linejoin: round;
        stroke-width: 1.5;
      }
    }
    .sidebar.collapsed .collapse-toggle {
      margin-inline: 0;
      margin-bottom: 0.5rem;
    }
    nav {
      /* Keeps the open width while the column animates, so labels don't wrap mid-slide. */
      min-width: calc(var(--sidebar-width) - 1.5rem - 1px);
      animation: sidebar-content-in var(--duration-slow) var(--ease-out);
      display: flex;
      flex: 1 0 auto;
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
    }
    h2:first-child {
      margin-top: 0;
    }
    .section-heading {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.25rem;
      min-height: 1.75rem;
      margin: 1rem 0 0.375rem;
      padding: 0 0.25rem 0 0.75rem;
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
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        color: var(--ink-muted);
        font-size: var(--text-xs);
        font-weight: 600;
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
      /* Floats over the heading's right edge so the hidden menu doesn't squeeze the title. */
      position: absolute;
      top: 50%;
      right: 0.25rem;
      display: flex;
      transform: translateY(-50%);
      background: var(--theme-surface);
      opacity: 0;
      transition: opacity var(--duration-fast) var(--ease-out);
      .section-heading:hover &,
      .section-heading:focus-within & {
        opacity: 1;
      }
    }
    a {
      display: flex;
      min-height: 2.375rem;
      align-items: center;
      gap: 0.75rem;
      padding: 0.4375rem 0.75rem;
      border-radius: 0.5rem;
      color: var(--ink);
      font-size: var(--text-base);
      text-decoration: none;
      transition: background var(--duration-fast) var(--ease-out);
      &:hover {
        background: var(--hover-bg);
      }
      /* The current page: tinted in the theme color, so it reads at a glance. */
      &.active {
        background: color-mix(in srgb, var(--theme-primary) 10%, transparent);
        color: var(--theme-primary);
        font-weight: 600;
      }
      app-project-icon {
        width: 1.125rem;
        height: 1.125rem;
      }
    }
    .nav-list {
      display: flex;
      flex-direction: column;
      gap: 0.125rem;
    }
    /* Favorites that don't all fit scroll inside their own list; the sidebar itself never does. */
    .nav-list.scrolls {
      /* Room under the list for the "more below" arrows, kept whether they show or not. */
      margin-bottom: 1.25rem;
      overflow-y: auto;
      overscroll-behavior: contain;
      scrollbar-width: thin;
    }
    .more-toggle {
      display: flex;
      width: 100%;
      min-height: 2.375rem;
      align-items: center;
      gap: 0.75rem;
      margin-top: 0.125rem;
      padding: 0.4375rem 0.75rem;
      border: 0;
      border-radius: 0.5rem;
      background: transparent;
      color: var(--ink);
      font: inherit;
      font-size: var(--text-base);
      text-align: left;
      cursor: pointer;
      &:hover {
        background: var(--hover-bg);
      }
      .chevron {
        margin-left: auto;
      }
      /* Mark the More destination when one of its pages is active. */
      &.has-active {
        background: var(--active-bg);
      }
    }
    .more-menu {
      min-width: 13rem;
      padding: 0.25rem;
      border: 1px solid var(--divider);
      border-radius: 0.5rem;
      background: var(--theme-surface);
      box-shadow: var(--elevation-2);
    }
    .more-item {
      min-height: 2.25rem;
      padding: 0.5rem 0.625rem;
      border-radius: 0.375rem;
      font-size: var(--text-sm);
      &.cdk-keyboard-focused {
        outline: 2px solid var(--theme-primary);
        outline-offset: -2px;
      }
    }
    /* Lines up with the rows below, which keep room for a drag handle on the right. */
    .pinned {
      margin-right: 1.5rem;
    }
    .nav-row {
      position: relative;
      display: flex;
      min-width: 0;
      align-items: center;
      > a {
        flex: 1;
        min-width: 0;
      }
    }
    .row-action {
      position: absolute;
      top: 50%;
      right: 1.875rem;
      display: grid;
      place-items: center;
      width: 1.5rem;
      height: 1.5rem;
      margin-top: -0.75rem;
      padding: 0;
      border: 0;
      border-radius: 0.375rem;
      background: transparent;
      color: var(--ink-muted);
      cursor: pointer;
      opacity: 0;
      .nav-row:hover &,
      .nav-row:focus-within & {
        opacity: 1;
      }
      &:hover {
        background: var(--hover-bg);
        color: var(--ink);
      }
      &:disabled {
        cursor: not-allowed;
        .nav-row:hover &,
        .nav-row:focus-within & {
          opacity: 0.4;
        }
      }
      svg {
        width: 0.875rem;
        height: 0.875rem;
        fill: none;
        stroke: currentColor;
        stroke-linecap: round;
        stroke-width: 1.75;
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
      width: 1.125rem;
      height: 1.125rem;
      flex: 0 0 auto;
      fill: none;
      stroke: currentColor;
      stroke-linecap: round;
      stroke-linejoin: round;
      stroke-width: 1.5;
    }
    .rail {
      animation: sidebar-content-in var(--duration-slow) var(--ease-out);
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.25rem;
    }
    .rail-link {
      justify-content: center;
      width: 2.25rem;
      height: 2.25rem;
      min-height: 0;
      padding: 0;
      border: 0;
      background: transparent;
      color: var(--ink-muted);
      font: inherit;
      cursor: pointer;
      &:hover,
      &.active {
        color: var(--ink);
      }
      .nav-icon,
      app-project-icon {
        width: 1.125rem;
        height: 1.125rem;
      }
    }
    .rail-divider {
      width: 1.25rem;
      margin: 0.375rem 0;
      border-top: 1px solid var(--divider);
    }
    .calendar-block {
      /* Sits at the foot of the sidebar when there is room. */
      margin-top: auto;
      padding: 0.5rem 0.625rem 0;
      border-top: 1px solid var(--divider);
    }
    .archive-link {
      min-height: 2rem;
      margin-top: 0.25rem;
      border-top: 1px solid var(--divider);
      padding-top: 0.375rem;
    }
    /* A hover peek widens the layout without changing the saved collapsed state. */
    .sidebar.collapsed.peek {
      position: sticky;
      top: 0;
      width: auto;
      align-items: stretch;
      padding-inline: 0.75rem;
      animation: sidebar-peek-in var(--duration-fast) var(--ease-out);
      .collapse-toggle {
        margin: 0 0 0.75rem 0.0625rem;
      }
    }
    @keyframes sidebar-peek-in {
      from {
        transform: translateX(-1rem);
        opacity: 0.4;
      }
    }
    .favorite {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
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
    @keyframes sidebar-content-in {
      from {
        opacity: 0;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      nav,
      .rail,
      .sidebar.collapsed.peek {
        animation: none;
      }
    }
    .drawer-backdrop {
      display: none;
    }
    /*
     * Narrow screens: still a sidebar. Closed, it is the same rail of icons as on a desktop.
     * Open, it slides over the page as a drawer, with the page dimmed behind it.
     */
    @media (max-width: 760px) {
      /*
       * Pinned to the screen's left edge, top to bottom, so the rail runs the full height however
       * long or short the page is and however the phone's address bar changes the screen height.
       */
      .sidebar {
        position: fixed;
        top: 0;
        bottom: 0;
        left: 0;
        z-index: 21;
        box-sizing: border-box;
        width: var(--sidebar-collapsed-width);
        height: auto;
        overflow-y: auto;
      }
      .sidebar:not(.collapsed) {
        z-index: 31;
        width: min(var(--sidebar-width), calc(100vw - 3rem));
        box-shadow: var(--elevation-2);
        animation: sidebar-peek-in var(--duration-fast) var(--ease-out);
      }
      nav {
        min-width: 0;
      }
      .drawer-backdrop {
        position: fixed;
        inset: 0;
        z-index: 30;
        display: block;
        background: rgb(15 15 15 / 0.4);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NavigationSidebar {
  protected readonly sortOptions = SORT_OPTIONS;

  private readonly router = inject(Router);
  protected readonly tasksStore = inject(TasksStore);
  protected readonly sidebarState = inject(NavigationSidebarState);
  protected readonly projects = inject(ProjectsStore);
  private readonly projectService = inject(ProjectService);
  private readonly organization = inject(ProjectOrganizationService);
  private readonly settings = inject(SettingsStore);
  private readonly toast = inject(ToastService);
  private readonly modalUrl = inject(ModalUrlService);
  private readonly tasksApi = inject(TaskService);
  private readonly archiveUndo = inject(ArchiveUndoService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly checkingArchive = signal(false);
  protected readonly archivingProject = signal<{
    project: Project;
    unfinishedCount: number;
  } | null>(null);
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
  /**
   * How many favorite rows show before the list scrolls: at least three, more when the sidebar
   * is tall or the page is zoomed out. Worked out by fitFavorites() from the space left over.
   */
  private readonly favoritesThatFit = signal(SHOWN_FAVORITES);
  /** Height of one favorite row plus the gap to the next, measured by fitFavorites(). */
  protected readonly favoriteRowStride = signal(0);
  /** Every favorite is listed; the list scrolls inside the sidebar when they don't all fit. */
  protected readonly shownFavorites = computed(() => this.orderedFavorites());
  /** Whether favorites are hidden above or below the list's visible part, for the edge fades. */
  protected readonly favoritesMore = signal({ above: false, below: false });

  /**
   * The "more below" arrows: only while the list is capped and really hides favorites below,
   * and until the user has found the list.
   */
  protected readonly showFavoritesHint = computed(
    () =>
      this.favoritesListHeight() !== null &&
      this.favoritesMore().below &&
      !this.sidebarState.favoritesHintSeen(),
  );

  protected updateFavoritesMore(target: EventTarget | null): void {
    if (!(target instanceof HTMLElement)) return;
    // A few pixels of slack: rounding alone must not count as a hidden favorite.
    const above = target.scrollTop > 4;
    const below = target.scrollTop + target.clientHeight < target.scrollHeight - 4;
    const current = this.favoritesMore();
    if (current.above !== above || current.below !== below) {
      this.favoritesMore.set({ above, below });
    }
  }

  /** The list's height cap in px, or null while every favorite fits. */
  protected readonly favoritesListHeight = computed(() => {
    const total = this.orderedFavorites().length;
    const visible = Math.max(SHOWN_FAVORITES, this.favoritesThatFit());
    const stride = this.favoriteRowStride();
    return total > visible && stride > 0 ? visible * stride : null;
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
    if (
      path[0] === 'priorities' ||
      path[0] === 'labels' ||
      path[0] === 'statuses' ||
      path[0] === 'archive'
    ) {
      return path[0];
    }
    if (path[0] === 'dashboard') return 'dashboard';
    if (path[0] === 'settings') return path[1] ?? 'profile';
    if (path[0] !== 'home') return '';
    const section = tree.queryParams['tab'];
    const sections = ['inbox', 'tasks', 'projects'];
    return typeof section === 'string' && sections.includes(section) ? section : 'inbox';
  });

  /** The project the Tasks page is showing, so its "+" adds there; null elsewhere. */
  protected readonly openProjectId = computed(() => {
    if (this.activeSection() !== 'tasks') return null;
    const id = Number(this.router.parseUrl(this.url()).queryParams['project']);
    return Number.isInteger(id) && id > 0 ? id : null;
  });

  protected mainItemIsActive(id: string): boolean {
    if (this.activeSection() !== id) return false;
    if (id !== 'tasks') return true;
    const projectId = this.openProjectId();
    return (
      projectId === null || !this.favorites().some((project) => project.projectId === projectId)
    );
  }

  protected readonly filterActive = computed(() =>
    this.filterNavigationItems.some((item) => item.id === this.activeSection()),
  );

  private readonly aside = viewChild<ElementRef<HTMLElement>>('aside');
  private peekTimer: ReturnType<typeof setTimeout> | undefined;
  private hovering = false;

  private isHovered(): boolean {
    return this.hovering || Boolean(this.aside()?.nativeElement.matches(':hover'));
  }

  /** Hovering the collapsed rail opens the sidebar after a moment, on a mouse only. */
  protected hoverIn(): void {
    this.hovering = true;
    clearTimeout(this.peekTimer);
    if (!this.sidebarState.collapsed() || this.sidebarState.peeking() || !canPeek()) return;
    this.peekTimer = setTimeout(() => this.sidebarState.peeking.set(true), PEEK_OPEN_DELAY);
  }

  protected hoverOut(): void {
    this.hovering = false;
    clearTimeout(this.peekTimer);
    if (this.sidebarState.peeking())
      this.peekTimer = setTimeout(() => this.leavePeek(), PEEK_CLOSE_DELAY);
  }

  /** Closes the slid-out sidebar, unless the mouse came back or one of its menus is open. */
  private leavePeek(): void {
    if (this.hovering) return;
    if (document.querySelector('.cdk-overlay-container .cdk-menu')) {
      this.peekTimer = setTimeout(() => this.leavePeek(), PEEK_CLOSE_DELAY);
      return;
    }
    this.sidebarState.peeking.set(false);
  }

  protected closePeek(): void {
    clearTimeout(this.peekTimer);
    this.sidebarState.peeking.set(false);
  }

  /** Following a link from the slid-out sidebar keeps it open, as if the panel button was pressed. */
  protected pinOnLinkClick(event: MouseEvent): void {
    if (!(event.target as Element | null)?.closest('a[href]')) return;
    // On a narrow screen the open drawer covers the page, so following a link closes it.
    if (isNarrowScreen()) {
      this.closePeek();
      this.sidebarState.collapsed.set(true);
      return;
    }
    if (!this.sidebarState.collapsed() || !this.sidebarState.peeking()) return;
    this.closePeek();
    this.sidebarState.collapsed.set(false);
  }

  /** The panel button: while slid out, it keeps the sidebar open. */
  protected togglePinned(): void {
    this.closePeek();
    this.sidebarState.toggle();
  }

  /**
   * Makes the favorites list taller while there is room for whole rows above the calendar, and
   * shorter when the sidebar would have to scroll. Runs again after each change until it settles.
   */
  private fitFavorites(): void {
    const aside = this.aside()?.nativeElement;
    const calendar = aside?.querySelector<HTMLElement>('.calendar-block');
    const above = calendar?.previousElementSibling;
    const rows = aside?.querySelectorAll<HTMLElement>('[data-section="favorites"] .nav-row');
    if (!aside || !calendar || !above || !rows?.length) return;
    const first = rows[0].getBoundingClientRect();
    const rowHeight =
      rows.length > 1 ? rows[1].getBoundingClientRect().top - first.top : first.height;
    if (rowHeight <= 0) return;
    // Recheck which edges hide favorites once the current height is on screen.
    const list = rows[0].parentElement;
    requestAnimationFrame(() => this.updateFavoritesMore(list));
    if (Math.abs(rowHeight - this.favoriteRowStride()) > 0.5) {
      // The first measurement (or a new row size after zooming) changes the list's height cap,
      // so what was measured here is out of date: fit again once the new height is on screen.
      this.favoriteRowStride.set(rowHeight);
      requestAnimationFrame(() => this.fitFavorites());
      return;
    }

    const total = this.orderedFavorites().length;
    const shown = Math.min(total, Math.max(SHOWN_FAVORITES, this.favoritesThatFit()));
    const overflow = aside.scrollHeight - aside.clientHeight;
    const room = calendar.getBoundingClientRect().top - above.getBoundingClientRect().bottom;

    let next = shown;
    if (overflow > 1 && shown > SHOWN_FAVORITES) {
      next = Math.max(SHOWN_FAVORITES, shown - Math.ceil(overflow / rowHeight));
    } else if (overflow <= 1 && room >= rowHeight && shown < total) {
      next = Math.min(total, shown + Math.floor(room / rowHeight));
    }
    if (next !== shown) {
      this.favoritesThatFit.set(next);
      requestAnimationFrame(() => this.fitFavorites());
    }
  }

  constructor() {
    // Re-fit when the sidebar changes size (window, zoom, open/close) or the favorites change.
    afterNextRender(() => {
      const aside = this.aside()?.nativeElement;
      if (!aside || typeof ResizeObserver !== 'function') return;
      const observer = new ResizeObserver(() => this.fitFavorites());
      observer.observe(aside);
      this.destroyRef.onDestroy(() => observer.disconnect());
    });
    effect(() => {
      this.orderedFavorites();
      this.sidebarState.expandedSections();
      this.sidebarState.collapsed();
      this.sidebarState.peeking();
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => this.fitFavorites());
      }
    });
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.peekTimer);
      if (!this.isHovered()) this.sidebarState.peeking.set(false);
    });
    // Only close the slid-out sidebar on navigation when the pointer is no longer over it.
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        if (!this.isHovered()) this.closePeek();
      });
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

    // Keep the mini-calendar day dialog in sync with ?modal=day&modalDate=...
    let urlDayWasOpen = false;
    let daySignalWasOpen = false;
    effect(() => {
      const state = this.modalUrl.state();
      untracked(() => {
        const urlDate = state?.modal === 'day' ? (state.date ?? null) : null;
        if (urlDate && this.dayOpen() !== urlDate) this.dayOpen.set(urlDate);
        else if (!urlDate && urlDayWasOpen && this.dayOpen() !== null) this.dayOpen.set(null);
        urlDayWasOpen = urlDate !== null;
      });
    });
    effect(() => {
      const day = this.dayOpen();
      untracked(() => {
        if (day !== null) {
          daySignalWasOpen = true;
          this.modalUrl.open({ modal: 'day', date: day });
        } else if (daySignalWasOpen) {
          daySignalWasOpen = false;
          this.modalUrl.close('day');
        }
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

  /** The day whose tasks are shown in a dialog, after a click in the calendar. */
  protected readonly dayOpen = signal<string | null>(null);
  private readonly calendarTasks = inject(DashboardStore);

  /** A day with tasks shows them in a dialog; an empty day goes straight to adding one. */
  protected openDay(date: string): void {
    if (this.calendarTasks.tasksByDay().get(date)?.length) this.dayOpen.set(date);
    else this.tasksStore.creating.set({ projectId: null, dueDate: date });
  }

  protected addTaskFromDay(date: string): void {
    this.dayOpen.set(null);
    this.tasksStore.creating.set({ projectId: null, dueDate: date });
  }

  protected viewAllFromDay(date: string): void {
    this.dayOpen.set(null);
    this.openTasksForDate(date);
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

  protected editProject(project: Project): void {
    this.projects.editing.set(project.projectId);
  }

  protected isDefaultProject(project: Project): boolean {
    return this.projects.defaultProject()?.projectId === project.projectId;
  }

  protected setDefaultProject(project: Project): void {
    this.settings.save({ defaultProjectId: project.projectId }).subscribe({
      next: () => this.toast.info(`New tasks will go to “${project.name}”.`),
      error: (error: unknown) =>
        this.toast.error(
          settingsSaveError(
            error,
            `Couldn't make “${project.name}” the default. Please try again.`,
          ),
        ),
    });
  }

  /** Unstars the project, which takes it out of this list. */
  protected unfavorite(project: Project): void {
    this.organization.setFavorite(project, false).subscribe({
      next: () => this.toast.neutral(`“${project.name}” removed from favorites`),
      error: (error: unknown) =>
        this.toast.error(`Your change wasn't saved. ${mapProjectError(error).message}`),
    });
  }

  /** Checks for unfinished tasks before archiving; asks for confirmation when any exist. */
  protected archiveProject(project: Project): void {
    if (this.isDefaultProject(project)) {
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
            this.archivingProject.set({ project, unfinishedCount: tasks.length });
          } else {
            this.performArchiveProject(project);
          }
        },
        error: () => {
          this.toast.error(`Couldn't check tasks for “${project.name}”. Please try again.`);
        },
      });
  }

  protected confirmArchiveProject(): void {
    const target = this.archivingProject();
    if (!target) return;
    this.archivingProject.set(null);
    this.performArchiveProject(target.project);
  }

  protected cancelArchiveProject(): void {
    this.archivingProject.set(null);
  }

  private performArchiveProject(project: Project): void {
    this.archiveUndo.archive({ kind: 'project', id: project.projectId, name: project.name });
  }
}
