import {
  CdkDrag,
  type CdkDragDrop,
  CdkDragHandle,
  CdkDropList,
  moveItemInArray,
} from '@angular/cdk/drag-drop';
import { CdkScrollable } from '@angular/cdk/scrolling';
import { BoardControls } from '../../tasks/task-views/board-view/components/board-controls/board-controls';
import { BoardControlsState } from '../../tasks/task-views/board-view/board-controls.state';
import { TimelineControls } from '../../tasks/task-views/timeline-view/components/timeline-controls/timeline-controls';
import { TimelineControlsState } from '../../tasks/task-views/timeline-view/timeline-controls.state';
import { TableColumnsMenu } from '../../tasks/task-views/table-view/components/table-columns-menu/table-columns-menu';
import { ProjectIcon } from '../../projects/shared/components/project-icon/project-icon';
import { Logo } from '../../../shared/components/logo/logo';
import { FitText } from '../../../shared/directives/fit-text.directive';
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
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import {
  ActivatedRoute,
  NavigationEnd,
  Router,
  RouterLink,
  convertToParamMap,
} from '@angular/router';
import {
  EMPTY,
  Subject,
  catchError,
  defer,
  filter,
  finalize,
  forkJoin,
  from,
  map,
  mergeMap,
  of,
  skip,
  switchMap,
  toArray,
  Subscription,
} from 'rxjs';
import { SessionService } from '../../auth/session/session.service';
import { TaskListCache } from './task-list-cache';
import { AllTasksSnapshot } from '../../tasks/shared/state/all-tasks-snapshot';
import { mapProjectError } from '../../projects/project-crud/mappers/project-error.mapper';
import { ProjectService } from '../../projects/project-crud/services/project.service';
import { ProjectsStore } from '../../projects/shared/state/projects.store';
import { mapTaskError } from '../../tasks/task-crud/mappers/task-error.mapper';
import { TaskService } from '../../tasks/task-crud/services/task.service';
import { NewTaskDialog } from '../../tasks/task-crud/components/new-task-dialog/new-task-dialog';
import { TasksStore } from '../../tasks/shared/state/tasks.store';
import { PrioritiesStore } from '../../settings/state/priorities.store';
import type { Task } from '../../tasks/shared/types/task.types';
import type { PriorityTone } from '../../settings/utils/priority-tone.util';
import { TaskFilterBar } from '../../tasks/task-organization/components/filter-bar/filter-bar';
import {
  SortMenu,
  type SortChange,
} from '../../tasks/task-organization/components/sort-menu/sort-menu';
import { LabelService, type Label } from '../../tasks/task-organization/services/label.service';
import { TaskPressDirective } from '../../tasks/shared/directives/task-press.directive';
import { taskDueDate } from '../../tasks/shared/utils/task-due-date.util';
import { TaskActionsService } from '../../tasks/task-actions/task-actions.service';
import type { TaskMenuOrigin } from '../../tasks/task-actions/task-actions.types';
import { taskActionTarget } from '../../tasks/task-actions/utils/task-action-target.util';
import { BackToTop } from '../../../shared/components/back-to-top/back-to-top';
import { Pager, clampPage } from '../../../shared/components/pager/pager';
import { SettingsStore } from '../../settings/state/settings.store';
import {
  ArchiveUndoService,
  UNDO_DURATION_MS,
  type ArchiveHooks,
} from '../../archive/services/archive-undo.service';
import { ArchiveService } from '../../archive/services/archive.service';
import { ConfirmDialog } from '../../archive/components/confirm-dialog/confirm-dialog';
import { ToastService } from '../../../shared/services/toast.service';
import { TaskQueryStore } from '../../tasks/task-organization/state/task-query.store';
import {
  ALL_TASKS_SORT_OPTIONS,
  sameTaskQuery,
  taskSortField,
  toTaskListFilter,
} from '../../tasks/task-organization/utils/task-query-params.util';
import {
  reorderBlockedReason,
  withPositionOrder,
} from '../../tasks/task-organization/utils/reorder-tasks.util';
import { instantToDate, userTimeZone } from '../../tasks/task-scheduling/utils/date-format.util';
import {
  availableOnLabel,
  occurrenceAvailableOn,
} from '../../tasks/shared/utils/occurrence-due.util';
import { TaskDateLabel } from '../../tasks/shared/components/task-date-label/task-date-label';
import { StatusSelect } from '../../tasks/shared/components/status-select/status-select';
import { BoardView } from '../../tasks/task-views/board-view/board-view';
import { toBoardFilter } from '../../tasks/task-views/board-view/services/task-board.service';
import type { BoardFilter } from '../../tasks/task-views/board-view/types/task-board.types';
import { TableView } from '../../tasks/task-views/table-view/table-view';
import type { TableSort } from '../../tasks/task-views/types/task-view.types';
import { TimelineView } from '../../tasks/task-views/timeline-view/timeline-view';
import {
  ViewSwitcher,
  toTaskView,
  type TaskView,
} from '../../tasks/task-views/view-switcher/view-switcher';
import { CompletionSaver } from '../../tasks/shared/services/completion-saver';

/**
 * The query parameters for the Tasks tab's view and board project. Home already uses `view`
 * for the Projects tab, so these have their own names.
 */
export const TASK_VIEW_PARAM = 'taskView';

/** Where each tab's last view is remembered, e.g. habittracker.homeView.tasks. */
export const homeViewStorageKey = (section: string) => `habittracker.homeView.${section}`;

function readHomeView(section: string): string | null {
  try {
    return localStorage.getItem(homeViewStorageKey(section));
  } catch {
    // Storage blocked: the tab just opens on the list.
    return null;
  }
}

function saveHomeView(section: string, view: string): void {
  try {
    localStorage.setItem(homeViewStorageKey(section), view);
  } catch {
    // Full or blocked storage: the view just isn't remembered.
  }
}
export const BOARD_PROJECT_PARAM = 'boardProject';

@Component({
  selector: 'app-tasks-page',
  imports: [
    CdkDropList,
    CdkDrag,
    CdkDragHandle,
    Logo,
    FitText,
    NewTaskDialog,
    RouterLink,
    ProjectIcon,
    TaskFilterBar,
    SortMenu,
    TaskDateLabel,
    StatusSelect,
    BoardView,
    TableView,
    TimelineView,
    ViewSwitcher,
    TaskPressDirective,
    BackToTop,
    Pager,
    ConfirmDialog,
    CdkScrollable,
    TableColumnsMenu,
    BoardControls,
    TimelineControls,
  ],
  providers: [TaskQueryStore, BoardControlsState, TimelineControlsState],
  templateUrl: './tasks-page.html',
  styleUrls: ['./tasks-page.scss', './tasks-page-completed.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TasksPage {
  protected readonly projectsStore = inject(ProjectsStore);
  protected readonly priorities = inject(PrioritiesStore);

  private readonly projects = inject(ProjectService);
  private readonly tasksApi = inject(TaskService);
  private readonly taskActions = inject(TaskActionsService);
  protected readonly tasksStore = inject(TasksStore);
  private readonly completion = inject(CompletionSaver);
  private readonly destroyRef = inject(DestroyRef);
  private readonly session = inject(SessionService);
  private readonly cache = inject(TaskListCache);
  private readonly allTasks = inject(AllTasksSnapshot);
  private readonly labelsApi = inject(LabelService);
  /** Filters and sort, kept in the URL next to ?tab=tasks. */
  protected readonly query = inject(TaskQueryStore);
  protected readonly sortOptions = ALL_TASKS_SORT_OPTIONS;
  protected readonly labels = signal<Label[]>([]);
  protected readonly labelsError = signal<string | null>(null);

  private readonly taskList = signal<Task[]>([]);
  /** Active pages show open tasks; Completed is a reverse-chronological completion log. */
  protected readonly tasks = computed(() => {
    const completedPage = this.section() === 'completed';
    const visible = this.taskList().filter((task) => (task.completedAt !== null) === completedPage);
    if (completedPage) {
      return [...visible].sort(
        (left, right) =>
          (right.completedAt ?? '').localeCompare(left.completedAt ?? '') ||
          left.taskId - right.taskId,
      );
    }
    if (this.query.query().orderBy) return visible;
    if (this.view() === 'list') {
      if (this.isAllTasksManual()) {
        const taskOrder = new Map(visible.map((task, index) => [task.taskId, index]));
        return [...visible].sort(
          (left, right) =>
            (left.manualPosition || Number.MAX_SAFE_INTEGER) -
              (right.manualPosition || Number.MAX_SAFE_INTEGER) ||
            taskOrder.get(left.taskId)! - taskOrder.get(right.taskId)!,
        );
      }
      // Project-scoped lists retain their saved project order.
      const projectOrder = new Map(
        this.projectsStore.active().map((project, index) => [project.projectId, index]),
      );
      const taskOrder = new Map(visible.map((task, index) => [task.taskId, index]));
      const orderOf = (task: Task) =>
        task.projectId === 0
          ? (projectOrder.get(this.projectsStore.inbox()?.projectId ?? 0) ?? -1)
          : (projectOrder.get(task.projectId) ?? Number.MAX_SAFE_INTEGER);
      return [...visible].sort(
        (left, right) =>
          orderOf(left) - orderOf(right) ||
          taskOrder.get(left.taskId)! - taskOrder.get(right.taskId)!,
      );
    }
    return [...visible].sort(
      (left, right) =>
        (left.prioritySortOrder ?? left.priorityId) -
          (right.prioritySortOrder ?? right.priorityId) ||
        (taskDueDate(left) ?? '9999-12-31').localeCompare(taskDueDate(right) ?? '9999-12-31') ||
        left.taskId - right.taskId,
    );
  });
  private readonly settings = inject(SettingsStore);
  /** Rows per page: Settings → Config's list limit. */
  protected readonly listLimit = this.settings.listLimit;
  /** The page the arrows have moved to; a new filter, sort or page scope starts again at 1. */
  private readonly listPageWanted = signal(0);
  /** Pulled back when archiving or completing emptied the last page. */
  protected readonly listPage = computed(() =>
    clampPage(this.listPageWanted(), this.tasks().length, this.listLimit()),
  );
  protected setListPage(page: number): void {
    this.startPaging(page > this.listPage() ? 'next' : 'prev');
    this.listPageWanted.set(page);
  }

  /**
   * Set while a page change renders: the old page's rows go at once (no collapse), and the new
   * page slides in from the side the user is moving to. Other changes keep the row animations.
   */
  private readonly paging = signal<'next' | 'prev' | null>(null);
  private pagingTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly stopPagingTimer = inject(DestroyRef).onDestroy(() =>
    clearTimeout(this.pagingTimer),
  );
  protected readonly rowEnter = computed(() => {
    const paging = this.paging();
    return paging === 'next' ? 'page-in-next' : paging === 'prev' ? 'page-in-prev' : 'row-enter';
  });
  protected readonly rowLeave = computed(() => (this.paging() ? 'page-out' : 'row-leave'));

  private startPaging(direction: 'next' | 'prev'): void {
    clearTimeout(this.pagingTimer);
    this.paging.set(direction);
    this.pagingTimer = setTimeout(() => this.paging.set(null), 400);
  }
  /** The rows on screen: one page, as many as Settings → Config allows. */
  protected readonly visibleTasks = computed(() => {
    const start = this.listPage() * this.listLimit();
    return this.tasks().slice(start, start + this.listLimit());
  });
  private readonly resetListPage = effect(() => {
    this.query.query();
    this.section();
    this.projectScope();
    untracked(() => this.listPageWanted.set(0));
  });
  protected readonly loading = signal(true);
  /** A filter change is reloading the list; the current tasks stay on screen meanwhile. */
  protected readonly refreshing = signal(false);
  /** Another section or project is loading and none of its tasks are known yet. */
  protected readonly switching = signal(false);
  /**
   * Each reload replaces the one before it, so a slow old answer never wins. A 'filter' reload
   * keeps the list on screen, dimmed; a 'switch' to another section shows that section's last
   * known list at once (or nothing, never the previous section's tasks) and refreshes it quietly.
   */
  private readonly reloads = new Subject<'filter' | 'switch'>();
  protected readonly loadError = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly busyTasks = signal<ReadonlySet<number>>(new Set());

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly viewParam = TASK_VIEW_PARAM;
  protected readonly views: readonly TaskView[] = ['list', 'table', 'board', 'timeline'];
  /** The selected task view; the URL keeps it. */
  protected readonly view = signal<TaskView>('list');
  /** The project named in the URL, if any. */
  private readonly requestedProject = computed(() => this.query.query().projectId);
  private readonly requestedBoardProject = signal<number | null>(null);
  protected readonly section = signal('inbox');
  private readonly projectScope = computed(() =>
    this.section() === 'inbox'
      ? (this.projectsStore.inbox()?.projectId ?? null)
      : this.requestedProject(),
  );
  protected readonly heading = computed(() => {
    switch (this.section()) {
      case 'inbox':
        return 'Inbox';
      case 'today':
        return 'Today';
      case 'upcoming':
        return 'Upcoming';
      case 'overdue':
        return 'Overdue';
      case 'completed':
        return 'Completed';
      default:
        return this.requestedProject()
          ? (this.projectsStore.byId(this.requestedProject()!)?.name ?? 'Tasks')
          : 'Tasks';
    }
  });
  protected readonly description = computed(() => {
    switch (this.section()) {
      case 'inbox':
        return 'Capture quick tasks here before assigning them to a project.';
      case 'today':
        return 'Focus on tasks due today across all your projects.';
      case 'upcoming':
        return 'Plan ahead with tasks due after today.';
      case 'overdue':
        return 'Review tasks whose due dates have passed and decide what to do next.';
      case 'completed':
        return 'Your finished tasks, with earlier completions preserved as read-only history.';
      case 'tasks': {
        const projectId = this.requestedProject();
        const picked = this.query.query().projectIds;
        if (!projectId && picked.length > 1) {
          // Several projects picked in the filter: name them, the first few in full.
          const names = picked.map((id) => this.projectsStore.byId(id)?.name ?? 'a project');
          const shown = names.slice(0, 3);
          const more = names.length - shown.length;
          return more > 0
            ? `Tasks in ${shown.join(', ')} and ${more} more.`
            : `Tasks in ${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}.`;
        }
        if (!projectId) {
          return 'All active tasks across your projects. Choose List, Table, Board, or Timeline.';
        }
        // A project shows its own description, the one on its card; otherwise a plain line.
        const project = this.projectsStore.byId(projectId);
        return project?.description?.trim() || `Tasks in ${project?.name ?? 'this project'}.`;
      }
      default:
        return 'Your active tasks.';
    }
  });
  /** The project this page is showing, when it's one project other than the Inbox (which can't be edited). */
  protected readonly scopedProject = computed(() => {
    const id = this.section() === 'tasks' ? this.requestedProject() : null;
    const project = id ? this.projectsStore.byId(id) : undefined;
    return project && !project.isInbox ? project : null;
  });
  protected readonly projectId = this.projectScope;
  /** The Inbox or a single project: every row is in the same project, so no Project column. */
  protected readonly oneProject = computed(
    () => this.section() === 'inbox' || this.projectScope() !== null,
  );
  /**
   * The board's project: the one in the URL if it is still active, otherwise null, which shows
   * the project selected for this page.
   */
  protected readonly boardProjectId = computed(() => {
    const requested = this.requestedBoardProject() ?? this.projectScope();
    if (requested === null) return null;
    return this.projectsStore.active().some((p) => p.projectId === requested) ? requested : null;
  });
  /** The board's or timeline's filters; a new object reloads it. */
  protected readonly boardFilter = signal<BoardFilter>({});
  protected readonly today = computed(() =>
    instantToDate(new Date().toISOString(), userTimeZone(this.session.currentUser()?.timezone)),
  );
  private previousQuery = this.query.query();

  constructor() {
    this.syncRouteState(false);
    // A task edited in a popup opened from elsewhere (search, a new task): reload the list.
    toObservable(this.tasksStore.edits)
      .pipe(skip(1), takeUntilDestroyed())
      .subscribe(() => this.reloadView());
    if (this.view() === 'board' || this.view() === 'timeline') {
      this.boardFilter.set(toBoardFilter(this.filter()));
    }
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.syncRouteState(true));
    this.reloads
      .pipe(
        switchMap((reason) => {
          const filter = this.taskFilter();
          this.loadError.set(null);
          if (reason === 'switch') {
            const cached = this.instantList(filter);
            this.taskList.set(cached ? [...cached] : []);
            this.switching.set(!cached);
          } else {
            this.refreshing.set(true);
          }
          return this.tasksApi.listAll(filter).pipe(
            finalize(() => {
              this.refreshing.set(false);
              this.switching.set(false);
            }),
            catchError((error: unknown) => {
              this.loadError.set(mapTaskError(error).message);
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((tasks) => this.taskList.set(tasks));
    this.query.changes$.pipe(takeUntilDestroyed()).subscribe(() => {
      this.syncRouteState(false);
      this.reloadView();
    });
    this.tasksApi.completions
      .pipe(takeUntilDestroyed())
      .subscribe(({ taskId, completedAt, statusId, status }) => {
        const patch: Partial<Task> = {
          completedAt,
          ...(statusId === undefined ? {} : { statusId }),
          ...(status === undefined ? {} : { status }),
        };
        // A task reopened from the Completed section joins the open list straight away.
        const fromCompleted = this.completedList().find((task) => task.taskId === taskId);
        this.taskList.update((tasks) =>
          tasks.some((task) => task.taskId === taskId)
            ? tasks.map((task) => (task.taskId === taskId ? { ...task, ...patch } : task))
            : completedAt === null && fromCompleted
              ? [...tasks, { ...fromCompleted, ...patch }]
              : tasks,
        );
        this.completedList.update((tasks) =>
          tasks.map((task) => (task.taskId === taskId ? { ...task, ...patch } : task)),
        );
      });
    // What the page shows, ticks and archiving included, is what a return visit starts from.
    effect(() => {
      const settled =
        !this.loading() && !this.switching() && !this.refreshing() && !this.loadError();
      if (settled) this.cache.set(this.taskFilter(), this.taskList());
    });
    effect(() => {
      const filter = this.completedFilter();
      if (filter && !this.completedLoading() && !this.completedError()) {
        this.cache.set(filter, this.completedList());
      }
    });
    // The Completed section loads its own list whenever the page's scope changes.
    effect(() => {
      const show = this.showCompletedSection();
      this.completedFilter();
      untracked(() => (show ? this.loadCompleted() : this.completedList.set([])));
    });
    this.labelsApi
      .list()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (labels) => this.labels.set(labels),
        error: () => this.labelsError.set('Could not load labels. Please try again.'),
      });
    this.load();
  }

  protected load(): void {
    this.loadError.set(null);
    // Back on a list seen before (say, from the Dashboard), or one the app already has the tasks
    // for: show it while a fresh copy loads.
    const cached = this.projectsStore.loaded() ? this.instantList(this.taskFilter()) : undefined;
    if (cached) this.taskList.set([...cached]);
    this.loading.set(!cached);
    const projects = this.projectsStore.loaded()
      ? of(this.projectsStore.projects())
      : this.projects.refresh();
    const tasks = defer(() => this.tasksApi.listAll(this.taskFilter()));
    // Only the Inbox needs the projects first, to know which project is the Inbox. Everywhere
    // else both load at once, so the list waits one round trip instead of two.
    const needsProjectsFirst = this.section() === 'inbox' && !this.projectsStore.loaded();
    (needsProjectsFirst
      ? projects.pipe(switchMap(() => tasks))
      : forkJoin([projects, tasks]).pipe(map(([, list]) => list))
    )
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (tasks) => this.taskList.set(tasks),
        error: (error: unknown) => {
          const taskError = mapTaskError(error);
          const projectError = mapProjectError(error);
          this.loadError.set(
            taskError.message !== 'Something went wrong. Please try again.'
              ? taskError.message
              : projectError.message,
          );
        },
      });
  }

  /** Reloads whichever view is on screen with the current filters. */
  private reloadView(reason: 'filter' | 'switch' = 'filter'): void {
    if (this.view() === 'board' || this.view() === 'timeline') {
      this.boardFilter.set(toBoardFilter(this.filter()));
    } else {
      this.reloads.next(reason);
    }
  }

  private syncRouteState(reload: boolean): void {
    const previousProject = this.projectScope();
    const previousSection = this.section();
    const params = convertToParamMap(this.router.parseUrl(this.router.url).queryParams);
    const requestedSection = params.get('tab');
    const sections = ['inbox', 'today', 'upcoming', 'overdue', 'completed', 'tasks'];
    const isHome = this.router.url.split(/[?#]/)[0] === '/home';
    this.section.set(
      requestedSection === 'dashboard'
        ? 'inbox'
        : requestedSection && sections.includes(requestedSection)
          ? requestedSection
          : isHome
            ? 'inbox'
            : 'tasks',
    );
    // The URL's view wins and is remembered for this tab; without one, the tab opens on the view
    // last picked in it, so going to another tab and back keeps it. Completed is always a list.
    const urlView = params.get(TASK_VIEW_PARAM);
    const section = this.section();
    if (section !== 'completed' && urlView !== null) saveHomeView(section, toTaskView(urlView));
    const view = section === 'completed' ? 'list' : toTaskView(urlView ?? readHomeView(section));
    const boardProject = Number(params.get(BOARD_PROJECT_PARAM));
    this.requestedBoardProject.set(
      Number.isInteger(boardProject) && boardProject > 0 ? boardProject : null,
    );
    const viewChanged = view !== this.view();
    if (viewChanged) this.view.set(view);
    // The tab's last filters come back until logout, unless the URL names its own.
    this.query.rememberAs(section);
    const queryChanged = !sameTaskQuery(this.previousQuery, this.query.query());
    this.previousQuery = this.query.query();
    if (reload && !queryChanged) {
      if (previousSection !== this.section() || previousProject !== this.projectScope()) {
        this.reloadView('switch');
      } else if (viewChanged && (view === 'board' || view === 'timeline')) {
        this.reloadView();
      }
    }
  }

  /** The empty value is All Projects, which drops the parameter. */
  protected selectBoardProject(projectId: number | null): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { [BOARD_PROJECT_PARAM]: projectId },
      queryParamsHandling: 'merge',
    });
  }

  protected setSort({ value, direction }: SortChange): void {
    this.query.set({ orderBy: taskSortField(value), orderDirection: direction });
  }

  protected setTableSort(sort: TableSort): void {
    this.query.set(sort);
  }

  /**
   * A list to show at once for this filter while the server's copy loads: the one shown last
   * time, or else, for a plain list of open tasks (no filters, the default order), the project's
   * open tasks from the tasks the app downloaded at start. Undefined when there's neither.
   */
  private instantList(filter: ReturnType<TasksPage['filter']>): readonly Task[] | undefined {
    const cached = this.cache.get(filter);
    if (cached) return cached;
    const plain =
      filter.status === 'active' &&
      Object.keys(filter).every((key) => key === 'status' || key === 'projectId');
    if (!plain) return undefined;
    return this.allTasks.activeTasks('projectId' in filter ? filter.projectId : undefined);
  }

  /** The API filter for the current query and page scope. */
  private filter() {
    const today = instantToDate(
      new Date().toISOString(),
      userTimeZone(this.session.currentUser()?.timezone),
    );
    const filter = {
      ...toTaskListFilter(this.query.query(), today),
      status: this.section() === 'completed' ? ('completed' as const) : ('active' as const),
    };
    const projectId = this.projectScope();
    return projectId === null ? filter : { ...filter, projectId };
  }

  private taskFilter() {
    const filter = this.filter();
    return this.section() !== 'completed' && this.view() === 'list'
      ? withPositionOrder(filter)
      : filter;
  }

  protected readonly reordering = signal(false);
  protected readonly isAllTasksManual = computed(
    () => this.section() === 'tasks' && this.projectScope() === null,
  );
  protected readonly canReorder = computed(() => {
    const query = { ...this.query.query(), projectId: null };
    return (
      this.section() !== 'completed' &&
      this.view() === 'list' &&
      !this.loading() &&
      !this.refreshing() &&
      !this.switching() &&
      this.taskList().length > 1 &&
      reorderBlockedReason(query, this.taskList().length) === null
    );
  });
  protected readonly reorderableProjectIds = computed(() => {
    if (!this.canReorder()) return new Set<number>();
    const counts = new Map<number, number>();
    for (const task of this.taskList()) {
      counts.set(task.projectId, (counts.get(task.projectId) ?? 0) + 1);
    }
    return new Set([...counts].filter(([, count]) => count > 1).map(([projectId]) => projectId));
  });

  protected canReorderTask(task: Task): boolean {
    return (
      this.canReorder() &&
      (this.isAllTasksManual() || this.reorderableProjectIds().has(task.projectId))
    );
  }

  protected moveTask(event: CdkDragDrop<Task[]>): void {
    if (!this.canReorder() || this.reordering()) return;

    const previous = this.taskList();
    const currentOrder = this.tasks();
    const next = [...currentOrder];
    const offset = this.listPage() * this.listLimit();
    const from = offset + event.previousIndex;
    const to = offset + event.currentIndex;
    if (from === to || from < 0 || to < 0 || from >= next.length || to >= next.length) return;

    const currentFrom = currentOrder[from];
    const currentTo = currentOrder[to];
    if (
      !currentFrom ||
      !currentTo ||
      (!this.isAllTasksManual() && currentFrom.projectId !== currentTo.projectId) ||
      !this.canReorderTask(currentFrom)
    ) {
      return;
    }

    moveItemInArray(next, from, to);
    const allTasks = this.isAllTasksManual();
    const projectId = currentFrom.projectId;
    const reorderProjectId = allTasks || projectId === 0 ? null : projectId;
    const nextTaskIds = allTasks
      ? next.map((task) => task.taskId)
      : next.filter((task) => task.projectId === projectId).map((task) => task.taskId);
    const reorderedTasks = allTasks
      ? next.map((task, index) => ({ ...task, manualPosition: index + 1 }))
      : next;
    this.taskList.set(reorderedTasks);
    this.reordering.set(true);
    this.actionError.set(null);
    this.tasksApi
      .reorder(reorderProjectId, nextTaskIds, allTasks ? 'all' : 'project')
      .pipe(
        finalize(() => this.reordering.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        error: (error: unknown) => {
          this.taskList.set(previous);
          this.actionError.set(`Your new order wasn't saved. ${mapTaskError(error).message}`);
        },
      });
  }

  protected projectName(projectId: number): string {
    return this.projectsStore.byId(projectId)?.name ?? 'Inbox';
  }

  protected projectColor(projectId: number): string | null {
    return this.projectsStore.byId(projectId)?.color ?? null;
  }

  protected projectIcon(projectId: number): string | null {
    return this.projectsStore.byId(projectId)?.icon ?? null;
  }

  /** A row's priority tint, left accent and name. */
  protected tone(priorityId: number): PriorityTone {
    return this.priorities.toneOf(priorityId);
  }

  protected isBusy(task: Task): boolean {
    return this.busyTasks().has(task.taskId);
  }

  /** "Available on Nov 22" for a repeat that isn't due yet, otherwise null. */
  protected notDueLabel(task: Task): string | null {
    const today = instantToDate(
      new Date().toISOString(),
      userTimeZone(this.session.currentUser()?.timezone),
    );
    const day = occurrenceAvailableOn(
      {
        isRecurring: task.isRecurring,
        done: task.completedAt !== null,
        occurrence: task.dueDate ?? task.scheduledDate,
      },
      today,
    );
    return day ? availableOnLabel(day) : null;
  }

  protected isCompletedToday(task: Task): boolean {
    return task.completedAt !== null && this.completionDate(task) === this.today();
  }

  protected completionDate(task: Task): string {
    return task.completedAt
      ? instantToDate(task.completedAt, userTimeZone(this.session.currentUser()?.timezone))
      : '';
  }

  protected canToggleCompleted(task: Task): boolean {
    if (this.isBusy(task)) return false;
    if (task.completedAt !== null) {
      // Only today's completions can be undone, on the Completed page or in its section.
      return this.isCompletedToday(task);
    }
    return this.notDueLabel(task) === null;
  }

  protected toggleCompleted(task: Task, checkbox: HTMLInputElement): void {
    if (!this.canToggleCompleted(task)) return;
    // The box shows the click at once; the save waits until the user stops clicking it.
    const wasCompleted = task.completedAt !== null;
    this.actionError.set(null);
    this.completion.set(task.taskId, checkbox.checked, wasCompleted, {
      sending: () => this.setBusy(task.taskId, true),
      finished: () => this.setBusy(task.taskId, false),
      failed: (error) => {
        checkbox.checked = wasCompleted;
        this.actionError.set(mapTaskError(error).message);
      },
    });
  }

  /**
   * New tasks go to the project on screen: the board's project, or the project this page is
   * showing. Otherwise they go to the default project chosen in Settings (the Inbox when none is
   * chosen).
   */
  protected openNewTaskDialog(): void {
    const boardProject = this.view() === 'board' ? this.boardProjectId() : null;
    const projectId =
      this.section() === 'inbox'
        ? (this.projectsStore.inbox()?.projectId ?? null)
        : (boardProject ??
          this.projectScope() ??
          this.projectsStore.defaultProject()?.projectId ??
          null);
    this.tasksStore.creating.set({ projectId });
  }

  protected addCreatedTask(task: Task): void {
    this.reloadView();
    this.taskList.update((tasks) =>
      tasks.some((item) => item.taskId === task.taskId) ? tasks : [...tasks, task],
    );
  }

  /** The task actions menu; the list reloads after a change so filters and order still apply. */
  protected openTaskMenu(task: Task, origin: TaskMenuOrigin): void {
    if (this.isBusy(task)) return;
    this.taskActions.openMenu(taskActionTarget(task), origin, {
      archive: this.archiveHooks(task.taskId),
      changed: () => this.reloadView(),
    });
  }

  /**
   * A completed task's menu (right-click or long press): same actions; afterwards both the open
   * list and the completed list load again, as either may now hold the task.
   */
  protected openCompletedMenu(task: Task, origin: TaskMenuOrigin): void {
    if (this.isBusy(task)) return;
    this.taskActions.openMenu(taskActionTarget(task), origin, {
      changed: () => {
        this.reloadView();
        this.loadCompleted();
      },
    });
  }

  /** The row's status pill: moves the task to the chosen status, then reloads the list. */
  protected changeStatus(task: Task, statusId: number): void {
    if (this.isBusy(task)) return;
    this.taskActions.setStatus(taskActionTarget(task), statusId, {
      changed: () => this.reloadView(),
    });
  }

  /** Holding a row moves the task to the default In progress status. */
  protected startTask(task: Task): void {
    if (this.isBusy(task) || task.status?.category === 'in_progress') return;
    this.taskActions.setDefaultStatus(taskActionTarget(task), 'in_progress', {
      changed: () => this.reloadView(),
    });
  }

  /** Archive takes the row out at once and puts it back on failure or Undo. */
  protected readonly archiveHooks = (taskId: number): ArchiveHooks => {
    const task = this.taskList().find((item) => item.taskId === taskId);
    return {
      apply: () => this.taskList.update((tasks) => tasks.filter((item) => item.taskId !== taskId)),
      rollback: () => {
        if (!task) return;
        this.taskList.update((tasks) =>
          tasks.some((item) => item.taskId === taskId) ? tasks : [...tasks, task],
        );
      },
    };
  };

  // ── Completed section ──────────────────────────────────────────────────────────────────────
  // Below the open tasks in List view on Tasks and Inbox: the scope's completed tasks, newest
  // first, each with an Archive button, plus "Archive all".

  private readonly archive$ = inject(ArchiveService);
  private readonly archiveUndo = inject(ArchiveUndoService);
  private readonly toast = inject(ToastService);
  private readonly completedList = signal<Task[]>([]);
  private readonly completedPageWanted = signal(0);
  protected readonly completedLoading = signal(false);
  /** The Completed section's request in flight; a new scope's load cancels it. */
  private completedRequest?: Subscription;
  protected readonly completedError = signal<string | null>(null);
  protected readonly completedOpen = signal(true);
  protected readonly archivingAll = signal(false);
  /** "Archive all" asks first, in a dialog. */
  protected readonly confirmingArchiveAll = signal(false);

  protected readonly showCompletedSection = computed(
    () => this.view() === 'list' && (this.section() === 'tasks' || this.section() === 'inbox'),
  );

  /** Completed here or on load, newest first; a task ticked on this page shows up at once. */
  protected readonly completedTasks = computed(() => {
    const byId = new Map<number, Task>();
    for (const task of this.completedList()) byId.set(task.taskId, task);
    for (const task of this.taskList()) byId.set(task.taskId, task);
    return [...byId.values()]
      .filter((task) => task.completedAt !== null && !task.isArchived)
      .sort(
        (left, right) =>
          (right.completedAt ?? '').localeCompare(left.completedAt ?? '') ||
          right.taskId - left.taskId,
      );
  });
  protected readonly completedPage = computed(() =>
    clampPage(this.completedPageWanted(), this.completedTasks().length, this.listLimit()),
  );
  protected readonly visibleCompleted = computed(() => {
    const start = this.completedPage() * this.listLimit();
    return this.completedTasks().slice(start, start + this.listLimit());
  });

  protected setCompletedPage(page: number): void {
    this.startPaging(page > this.completedPage() ? 'next' : 'prev');
    this.completedPageWanted.set(page);
  }

  protected toggleCompletedSection(): void {
    this.completedOpen.update((open) => !open);
  }

  /** The Completed section's API filter; null while the Inbox's id is not known yet. */
  private readonly completedFilter = computed(() => {
    const projectId = this.projectScope();
    // The Inbox page waits for the Inbox's id rather than briefly listing every project.
    if (this.section() === 'inbox' && projectId === null) return null;
    return projectId === null
      ? { status: 'completed' as const }
      : { status: 'completed' as const, projectId };
  });

  private loadCompleted(): void {
    const filter = this.completedFilter();
    if (!filter) return;
    // Another scope's completed tasks never show here: its own last list, or none, until loaded.
    this.completedList.set([...(this.cache.get(filter) ?? [])]);
    this.completedLoading.set(true);
    this.completedError.set(null);
    this.completedPageWanted.set(0);
    // A slow answer for the section just left must not land in this one.
    this.completedRequest?.unsubscribe();
    this.completedRequest = this.tasksApi
      .listAll(filter)
      .pipe(
        finalize(() => this.completedLoading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (tasks) => this.completedList.set(tasks),
        error: (error: unknown) => this.completedError.set(mapTaskError(error).message),
      });
  }

  /** Takes completed tasks off the page (archiving) or puts them back (Undo, or a failure). */
  private setCompletedArchived(tasks: readonly Task[], archived: boolean): void {
    const ids = new Set(tasks.map((task) => task.taskId));
    if (archived) {
      this.completedList.update((list) => list.filter((task) => !ids.has(task.taskId)));
      this.taskList.update((list) => list.filter((task) => !ids.has(task.taskId)));
    } else {
      this.completedList.update((list) => [
        ...list.filter((task) => !ids.has(task.taskId)),
        ...tasks,
      ]);
    }
  }

  /** Archives one completed task, with Undo. */
  protected archiveCompleted(task: Task): void {
    if (this.isBusy(task) || this.archivingAll()) return;
    this.archiveUndo.archive(
      { kind: 'task', id: task.taskId, name: task.title },
      {
        apply: () => this.setCompletedArchived([task], true),
        rollback: () => this.setCompletedArchived([task], false),
      },
    );
  }

  protected askArchiveAll(): void {
    if (this.completedTasks().length && !this.archivingAll()) this.confirmingArchiveAll.set(true);
  }

  protected confirmArchiveAll(): void {
    this.confirmingArchiveAll.set(false);
    this.archiveAllCompleted();
  }

  protected archiveAllMessage(): string {
    const count = this.completedTasks().length;
    const tasks = count === 1 ? '1 completed task' : `${count} completed tasks`;
    return `${tasks} will move to the Archive and leave this list. You can undo right after, or restore them from the Archive page later.`;
  }

  /** Archives every completed task in the section, a few requests at a time, with one Undo. */
  protected archiveAllCompleted(): void {
    const tasks = this.completedTasks();
    if (!tasks.length || this.archivingAll()) return;
    const noun = tasks.length === 1 ? 'completed task' : 'completed tasks';
    this.archivingAll.set(true);
    this.setCompletedArchived(tasks, true);
    this.setAllArchived(tasks, true).subscribe({
      next: (failed) => {
        this.archivingAll.set(false);
        if (failed.length) {
          this.setCompletedArchived(failed, false);
          this.toast.error(
            `${failed.length} of ${tasks.length} ${noun} couldn't be archived. Please try again.`,
          );
          return;
        }
        const archived = tasks;
        this.toast.show(`${archived.length} ${noun} archived`, {
          kind: 'warning',
          durationMs: UNDO_DURATION_MS,
          action: {
            label: 'Undo',
            run: () => {
              this.setCompletedArchived(archived, false);
              this.setAllArchived(archived, false).subscribe((stillArchived) => {
                if (!stillArchived.length) return;
                this.setCompletedArchived(stillArchived, true);
                this.toast.error("Some tasks couldn't be restored. They're on the Archive page.");
              });
            },
          },
        });
      },
    });
  }

  /** Archives or restores tasks, four at a time; emits the ones whose request failed. */
  private setAllArchived(tasks: readonly Task[], archived: boolean) {
    return from(tasks).pipe(
      mergeMap(
        (task) =>
          this.archive$.setArchived('task', task.taskId, archived).pipe(
            switchMap(() => EMPTY),
            catchError(() => of(task)),
          ),
        4,
      ),
      toArray(),
      takeUntilDestroyed(this.destroyRef),
    );
  }

  protected isOverdue(task: Task): boolean {
    const due = taskDueDate(task);
    return !task.completedAt && due !== null && due < this.today();
  }

  /** The due date shown in the list; a repeating task is due on its occurrence day. */
  protected dueOf(task: Task): string | null {
    return taskDueDate(task);
  }

  private setBusy(taskId: number, busy: boolean): void {
    this.busyTasks.update((tasks) => {
      const next = new Set(tasks);
      if (busy) next.add(taskId);
      else next.delete(taskId);
      return next;
    });
  }
}
