import { Injectable, InjectionToken, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  ActivatedRoute,
  NavigationEnd,
  Router,
  convertToParamMap,
  type Params,
} from '@angular/router';
import { Observable, Subject, debounce, filter, of, tap, timer } from 'rxjs';
import { CLEAR_MODAL_PARAMS } from '../../../../shared/services/modal-url.service';
import { DEFAULT_TASK_QUERY, type TaskQuery } from '../types/task-query.types';
import {
  activeFilterCount,
  sameTaskQuery,
  taskQueryFromParams,
  taskQueryToParams,
  updateTaskQuery,
} from '../utils/task-query-params.util';

/**
 * Where a page's last filters are kept until logout, e.g. habittracker.taskFilters.tasks.
 * SessionService.clear() removes every key with this prefix.
 */
export const TASK_FILTERS_STORAGE_PREFIX = 'habittracker.taskFilters.';

/** Removes every page's saved filters, so the next user starts from the defaults. */
export function clearSavedTaskFilters(): void {
  try {
    const keys = Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index));
    for (const key of keys) {
      if (key?.startsWith(TASK_FILTERS_STORAGE_PREFIX)) localStorage.removeItem(key);
    }
  } catch {
    // Storage blocked: nothing was saved.
  }
}

function readSavedQuery(key: string): TaskQuery | null {
  try {
    const raw = localStorage.getItem(key);
    const params: unknown = raw ? JSON.parse(raw) : null;
    return params && typeof params === 'object'
      ? taskQueryFromParams(convertToParamMap(params as Params))
      : null;
  } catch {
    return null;
  }
}

function saveQuery(key: string, query: TaskQuery): void {
  const params = Object.fromEntries(
    Object.entries(taskQueryToParams(query)).filter(([, value]) => value !== null),
  );
  try {
    localStorage.setItem(key, JSON.stringify(params));
  } catch {
    // Full or blocked storage: the filters just aren't kept.
  }
}

/** How long the list waits after the last filter change before asking the server again. */
export const TASK_QUERY_DEBOUNCE_MS = new InjectionToken<number>('TASK_QUERY_DEBOUNCE_MS', {
  factory: () => 250,
});

/**
 * The task list's filters and sort. The URL is the source of truth, so links, reloads and
 * Back keep them; this store mirrors it as a signal. Provide it on the page component, so it
 * reads that page's route and starts fresh on every visit.
 */
@Injectable()
export class TaskQueryStore {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly debounceMs = inject(TASK_QUERY_DEBOUNCE_MS);

  private readonly state = signal<TaskQuery>(
    taskQueryFromParams(this.route.snapshot.queryParamMap),
  );
  readonly query = this.state.asReadonly();
  readonly count = computed(() => activeFilterCount(this.state()));

  private readonly changed = new Subject<TaskQuery>();
  /** The query the last emitted reload was for, starting with the one the page opened with. */
  private lastEmitted = this.state();
  /** Where the user's filter changes are saved, set by rememberAs(); null keeps nothing. */
  private savedKey: string | null = null;

  /**
   * Coalesces quick filter changes; project changes emit immediately because they change the
   * list scope. Each emission differs from the previous one.
   */
  readonly changes$: Observable<TaskQuery> = this.changed.pipe(
    debounce((query) =>
      query.projectId !== this.lastEmitted.projectId || this.debounceMs <= 0
        ? of(query)
        : timer(this.debounceMs),
    ),
    filter((query) => !sameTaskQuery(query, this.lastEmitted)),
    tap((query) => (this.lastEmitted = query)),
  );

  constructor() {
    // Back, Forward or a link to the same page with other params.
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        const params = convertToParamMap(this.router.parseUrl(this.router.url).queryParams);
        const next = taskQueryFromParams(params);
        if (!sameTaskQuery(next, this.state())) this.apply(next, false);
      });
  }

  /**
   * Keeps this page's filters under `scope` (e.g. a tab) until logout. On switching to a scope
   * whose URL names no filters or sort, its saved ones come back; a URL that names some wins.
   * Returns whether saved filters were put back.
   */
  rememberAs(scope: string): boolean {
    const key = TASK_FILTERS_STORAGE_PREFIX + scope;
    if (key === this.savedKey) return false;
    this.savedKey = key;
    if (!sameTaskQuery(this.state(), DEFAULT_TASK_QUERY)) return false;
    const saved = readSavedQuery(key);
    if (!saved || sameTaskQuery(saved, this.state())) return false;
    this.apply(saved, true);
    return true;
  }

  set(changes: Partial<TaskQuery>): void {
    this.apply(updateTaskQuery(this.state(), changes), true);
  }

  /** Removes every filter but keeps the sort and the page's project scope. */
  clear(): void {
    const { projectId, orderBy, orderDirection } = this.state();
    this.apply({ ...DEFAULT_TASK_QUERY, projectId, orderBy, orderDirection }, true);
  }

  private apply(query: TaskQuery, writeUrl: boolean): void {
    this.state.set(query);
    // Only the user's own changes are saved; ones read from the URL are not.
    if (writeUrl && this.savedKey) saveQuery(this.savedKey, query);
    if (writeUrl) {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { ...taskQueryToParams(query), ...CLEAR_MODAL_PARAMS },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    }
    this.changed.next(query);
  }
}
