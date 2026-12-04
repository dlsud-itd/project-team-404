import { ProjectIcon } from '../../../projects/shared/components/project-icon/project-icon';
import { ProjectsStore } from '../../../projects/shared/state/projects.store';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  type ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { EMPTY, Subject, catchError, finalize, switchMap, tap } from 'rxjs';
import { ToastService } from '../../../../shared/services/toast.service';
import { ArchiveUndoService } from '../../../archive/services/archive-undo.service';
import { SessionService } from '../../../auth/session/session.service';
import { TasksStore } from '../../shared/state/tasks.store';
import { NewTaskDialog } from '../../task-crud/components/new-task-dialog/new-task-dialog';
import { mapTaskError, notDueAvailableOn } from '../../task-crud/mappers/task-error.mapper';
import { instantToDate, userTimeZone } from '../../task-scheduling/utils/date-format.util';
import { ResizeHandle, type ResizeStep } from './components/resize-handle/resize-handle';
import { TimelineBar } from './components/timeline-bar/timeline-bar';
import { TimelineHeader, type TimelineStep } from './components/timeline-header/timeline-header';
import { TaskTimelineService } from './services/task-timeline.service';
import { TimelineControlsState } from './timeline-controls.state';
import type {
  ApiTimeline,
  ApiTimelineBar,
  ApiTimelineGroup,
  TimelineFilter,
  TimelineZoom,
} from './types/task-timeline.types';
import {
  DAY_WIDTH_LIMITS,
  RESIZE_STEP,
  clampWidth,
  dayWidthForDrag,
  readTimelineLayout,
  saveTimelineLayout,
} from './utils/timeline-layout.util';
import {
  MIN_DAY_WIDTH,
  addDays,
  barGeometry,
  dateToX,
  dayCount,
  daysIn,
  inWindow,
  shiftWindow,
  windowFor,
  windowLabel,
  xToDate,
} from './utils/timeline-scale.util';
import { CompletionSaver } from '../../shared/services/completion-saver';

export const TIMELINE_PROJECT_GONE = 'This project is no longer available.';

/** How far, in pixels, scrolling must push on past an end of the month to move to the next one. */
export const EDGE_PULL_THRESHOLD = 40;
/** A pause this long (ms) starts a new push from nothing. */
const EDGE_IDLE_MS = 300;
/** After a move, pushes are ignored this long (ms), so one flick moves one month. */
export const EDGE_COOLDOWN_MS = 600;
/** Pixels per line, for wheels that scroll by lines. */
const LINE_HEIGHT = 16;
/** Days of the months either side shown, greyed, at each end of the Month view. */
export const EDGE_DAYS = 7;
/** A bar counts as out of view once less than this many pixels of it are on screen. */
const OFFSCREEN_SLACK = 8;

/** Where the chart is scrolled to, in pixels: the first one shown, how many show, and how many in all. */
interface Viewport {
  left: number;
  width: number;
  total: number;
}

/**
 * Dated tasks as a Gantt-style timeline: one bar per task from its start date to its
 * end date, grouped by project, a week or a month at a time.
 *
 * - Click a bar to edit its task; right-click it to Edit or Archive.
 * - Its round checkbox marks the task done or not done.
 * - Click an empty day to add a task that starts on that day.
 * - In the Month view, scrolling to the last day offers the next month with an arrow, and to the
 *   first day the previous one; scrolling there again, or pressing the arrow, moves to it.
 */
@Component({
  selector: 'app-timeline-view',
  imports: [NewTaskDialog, RouterLink, ResizeHandle, TimelineBar, TimelineHeader, ProjectIcon],
  templateUrl: './timeline-view.html',
  styleUrl: './timeline-view.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TimelineView {
  /** One project's tasks, or null for every project. */
  readonly projectId = input<number | null>(null);
  /** The Sprint 5 filters; a new object reloads the timeline, even when its values are unchanged. */
  readonly filter = input.required<TimelineFilter>();
  readonly filtersActive = input(false);
  /** The query parameter that holds the page's view, for the link to the List view. */
  readonly viewParam = input('view');

  /** A load failed; the page may drop filters the server refused. */
  readonly loadFailed = output<unknown>();
  readonly clearFilters = output<void>();

  private readonly api = inject(TaskTimelineService);
  private readonly tasksStore = inject(TasksStore);
  private readonly projectsStore = inject(ProjectsStore);
  private readonly archiveUndo = inject(ArchiveUndoService);
  private readonly toast = inject(ToastService);
  private readonly session = inject(SessionService);
  private readonly injector = inject(Injector);
  private readonly completion = inject(CompletionSaver);
  /** The page's toolbar, when it shows this timeline's controls; null shows them above the chart. */
  private readonly controls = inject(TimelineControlsState, { optional: true });
  protected readonly controlsInToolbar = this.controls !== null;
  /** A bar's state before the user started ticking it, to put back on undo or failure. */
  private readonly beforeTick = new Map<number, Pick<ApiTimelineBar, 'isDone' | 'isOverdue'>>();

  protected readonly today = signal(this.todayInUserZone());
  protected readonly zoom = signal<TimelineZoom>('week');
  /** A day inside the window on screen. */
  private readonly anchor = signal(this.today());
  protected readonly window = computed(() => windowFor(this.zoom(), this.anchor()));
  protected readonly includeCompleted = signal(false);

  protected readonly data = signal<ApiTimeline | null>(null);
  protected readonly loading = signal(false);
  /** The month being loaded after scrolling past an end, e.g. "December 2026"; a placeholder shows. */
  protected readonly edgeLoading = signal<string | null>(null);
  /** The end of the month whose arrow is showing: the right (1) or the left (-1). */
  protected readonly edgeArmed = signal<1 | -1 | null>(null);
  /** The month that arrow goes to, e.g. "December 2026". */
  protected readonly armedLabel = computed(() => {
    const direction = this.edgeArmed();
    return direction === null
      ? null
      : windowLabel('month', shiftWindow('month', this.window(), direction));
  });
  protected readonly error = signal<string | null>(null);
  /** The task open in the edit popup. */
  protected readonly editingTaskId = signal<number | null>(null);
  /** Tasks whose done state is saving. */
  protected readonly busyIds = signal<ReadonlySet<number>>(new Set());
  /** Read out by screen readers after a change. */
  protected readonly announcement = signal('');

  /**
   * The days drawn. In the Month view, a week of the months either side runs on at each end,
   * greyed; the Week view draws just its week.
   */
  protected readonly range = computed(() => {
    const window = this.window();
    return this.zoom() === 'month'
      ? { from: addDays(window.from, -EDGE_DAYS), to: addDays(window.to, EDGE_DAYS) }
      : window;
  });
  protected readonly days = computed(() =>
    daysIn(this.range()).map((day) => ({ ...day, outside: !inWindow(day.date, this.window()) })),
  );
  /** The month names above the days: one per run of days in the same month, in order. */
  protected readonly monthSegments = computed(() => {
    const segments: { key: string; label: string; count: number; outside: boolean }[] = [];
    for (const day of this.days()) {
      const key = day.date.slice(0, 7);
      const last = segments[segments.length - 1];
      if (last?.key === key) last.count++;
      else {
        segments.push({
          key,
          label: windowLabel('month', windowFor('month', day.date)),
          count: 1,
          outside: day.outside,
        });
      }
    }
    return segments;
  });
  /** Greyed days at the start and end of the Month view, as shares of the grid in percent. */
  protected readonly outsideBands = computed(() => {
    const range = this.range();
    const window = this.window();
    if (range.from === window.from) return null;
    return {
      start: dateToX(window.from, range),
      end: dateToX(addDays(window.to, 1), range),
    };
  });
  protected readonly minTrackWidth = computed(
    () => dayCount(this.range()) * MIN_DAY_WIDTH[this.zoom()],
  );
  /** One day as a share of the grid, in percent. */
  protected readonly dayShare = computed(() => 100 / dayCount(this.range()));
  protected readonly showsToday = computed(() => inWindow(this.today(), this.window()));
  /** The today line sits in the middle of today's column. */
  protected readonly todayX = computed(() =>
    inWindow(this.today(), this.range())
      ? dateToX(this.today(), this.range()) + this.dayShare() / 2
      : null,
  );
  protected readonly weekends = computed(() =>
    this.days()
      .filter((day) => day.isWeekend)
      .map((day) => dateToX(day.date, this.range())),
  );

  /** Where the chart is scrolled to; all 0 until it has been laid out. */
  protected readonly viewport = signal<Viewport>({ left: 0, width: 0, total: 0 });
  /** Tasks whose bar is scrolled wholly out of view, and on which side. */
  protected readonly offscreen = computed(() => {
    const sides = new Map<number, 'left' | 'right'>();
    const { left, width, total } = this.viewport();
    const data = this.data();
    if (!total || !width || !data) return sides;
    for (const group of data.projects) {
      for (const bar of group.bars) {
        const geometry = barGeometry(bar, this.range());
        if (!geometry) continue;
        const start = (geometry.left / 100) * total;
        const end = ((geometry.left + geometry.width) / 100) * total;
        if (end < left + OFFSCREEN_SLACK) sides.set(bar.id, 'left');
        else if (start > left + width - OFFSCREEN_SLACK) sides.set(bar.id, 'right');
      }
    }
    return sides;
  });
  /** Names List outright, so it wins over a view the page remembered for the project. */
  protected readonly listLinkParams = computed(() => ({ [this.viewParam()]: 'list' }));

  /*
   * The day width the viewer has dragged to, per zoom, remembered in this browser. Null is the
   * default: days that stretch to fit the screen.
   */
  private readonly dayWidths = signal(readTimelineLayout().dayWidth);
  protected readonly dayWidth = computed(() => this.dayWidths()[this.zoom()]);
  /** The day grid's fixed width, or null while the days fit the screen. */
  protected readonly trackWidth = computed(() => {
    const width = this.dayWidth();
    return width === null ? null : width * dayCount(this.range());
  });
  protected readonly dayLimits = computed(() => DAY_WIDTH_LIMITS[this.zoom()]);
  /** True while a handle is being dragged. */
  protected readonly resizing = signal(false);

  private readonly dayStrip = viewChild<ElementRef<HTMLElement>>('dayStrip');
  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');
  /** The width a drag started from, so each move is measured against it. */
  private dragStart = 0;

  /* Scrolling on past an end of the month: how far it has pushed, and when. */
  private edgePull = 0;
  private lastPullAt = 0;
  private cooldownUntil = 0;
  private touch: { x: number; y: number; lastX: number } | null = null;
  /** The scroller's last known position, to tell which way a scroll went. */
  private lastScroll: { scroller: HTMLElement; left: number } | null = null;
  /** Where to scroll to once the month moved to has drawn: its start (1) or its end (-1). */
  private landing: 1 | -1 | null = null;

  /**
   * Each load replaces the one before it, so a slow old answer never overwrites a newer one.
   * A silent load (after a change to a task) keeps the bars as they are until it answers.
   */
  private readonly loads = new Subject<{ silent: boolean }>();
  private shownProjectId: number | null | undefined = undefined;

  constructor() {
    this.loads
      .pipe(
        switchMap(({ silent }) => {
          if (!silent) this.loading.set(true);
          // The month this load fetches after scrolling past an end, if that is why it started.
          const edgeMonth = this.edgeLoading();
          return this.api
            .get(this.range(), {
              projectId: this.projectId(),
              includeCompleted: this.includeCompleted(),
              filter: this.filter(),
            })
            .pipe(
              tap(() => this.error.set(null)),
              catchError((error: unknown) => {
                this.error.set(this.errorMessage(error));
                this.loadFailed.emit(error);
                return EMPTY;
              }),
              finalize(() => {
                this.loading.set(false);
                // Answered, failed or replaced: the placeholder for this load has done its job. An
                // older load cut short by it must not take down the placeholder of a newer one.
                if (edgeMonth !== null && this.edgeLoading() === edgeMonth)
                  this.edgeLoading.set(null);
              }),
            );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((data) => {
        this.data.set(data);
        // The chart may only now exist, e.g. when the month before had nothing scheduled.
        if (this.landing !== null) this.land(this.landing, true);
      });

    // Keeps the toolbar's controls in step with the chart, and carries out their clicks.
    const controls = this.controls;
    if (controls) {
      effect(() =>
        controls.shown.set({
          zoom: this.zoom(),
          window: this.window(),
          includeCompleted: this.includeCompleted(),
          showsToday: this.showsToday(),
        }),
      );
      controls.requests.pipe(takeUntilDestroyed()).subscribe((request) => {
        if (request.kind === 'step') this.step(request.step);
        else if (request.kind === 'zoom') this.setZoom(request.zoom);
        else this.includeCompleted.set(request.on);
      });
      inject(DestroyRef).onDestroy(() => controls.shown.set(null));
    }

    effect(() => {
      const projectId = this.projectId();
      this.filter();
      this.window();
      this.includeCompleted();
      untracked(() => {
        // Another project's bars would mislead while the new ones load.
        if (projectId !== this.shownProjectId) {
          this.shownProjectId = projectId;
          this.data.set(null);
        }
        // An arrow offering the month beside the old one no longer applies.
        this.edgeArmed.set(null);
        this.reload();
      });
    });

    // Keeps the scroll position in step as the chart's box or the chart itself changes size.
    effect((onCleanup) => {
      const scroller = this.scroller()?.nativeElement;
      if (!scroller) return;
      untracked(() => this.measure(scroller));
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(() => this.measure(scroller));
      observer.observe(scroller);
      if (scroller.firstElementChild) observer.observe(scroller.firstElementChild);
      onCleanup(() => observer.disconnect());
    });
  }

  protected reload(silent = false): void {
    this.loads.next({ silent });
  }

  protected step(step: TimelineStep): void {
    if (step === 'today') {
      const today = this.todayInUserZone();
      this.today.set(today);
      this.anchor.set(today);
      return;
    }
    this.anchor.set(shiftWindow(this.zoom(), this.window(), step === 'next' ? 1 : -1).from);
  }

  /** Keeps today in view when it is on screen; otherwise opens on the window's first day. */
  protected setZoom(zoom: TimelineZoom): void {
    this.anchor.set(this.showsToday() ? this.today() : this.window().from);
    this.zoom.set(zoom);
  }

  /* ----- Moving month by scrolling past an end ----- */

  /**
   * Any scroll of the chart: dragging its scrollbar, a wheel, a touchpad or the keyboard. Arriving
   * at the last day offers the next month, and at the first day the previous one.
   */
  protected onEdgeScroll(scroller: HTMLElement): void {
    this.measure(scroller);
    const left = scroller.scrollLeft;
    // A new chart (after a move) starts at the far left.
    const before = this.lastScroll?.scroller === scroller ? this.lastScroll.left : 0;
    this.lastScroll = { scroller, left };
    const moved = left - before;
    // Scrolled back away from the end on offer: the offer goes.
    const armed = this.edgeArmed();
    if (armed !== null && !(armed === 1 ? this.atEnd(scroller) : this.atStart(scroller))) {
      this.edgeArmed.set(null);
    }
    if (moved > 0 && this.atEnd(scroller)) this.reachEdge(1);
    else if (moved < 0 && this.atStart(scroller)) this.reachEdge(-1);
  }

  /**
   * A sideways wheel or trackpad scroll. `scroller` is null where nothing scrolls (no tasks this
   * month), which counts as being at both ends. This is what moves a month that fits the screen,
   * where there is nothing to scroll and so no scroll to arrive anywhere.
   */
  protected onEdgeWheel(event: WheelEvent, scroller: HTMLElement | null): void {
    const scale = event.deltaMode === 1 ? LINE_HEIGHT : 1;
    // Shift turns a plain mouse wheel sideways.
    const dx = (event.deltaX || (event.shiftKey ? event.deltaY : 0)) * scale;
    const dy = (event.shiftKey ? 0 : event.deltaY) * scale;
    // Mostly up or down is scrolling the page, not the timeline.
    if (Math.abs(dx) <= Math.abs(dy)) return;
    this.pushPastEdge(dx, scroller);
  }

  protected onEdgeTouchStart(event: TouchEvent): void {
    const point = event.touches[0];
    this.touch = point ? { x: point.clientX, y: point.clientY, lastX: point.clientX } : null;
  }

  /** A finger dragging left moves on to later days, like scrolling right. */
  protected onEdgeTouchMove(event: TouchEvent, scroller: HTMLElement | null): void {
    const point = event.touches[0];
    const touch = this.touch;
    if (!point || !touch) return;
    const dx = touch.lastX - point.clientX;
    touch.lastX = point.clientX;
    if (Math.abs(point.clientX - touch.x) <= Math.abs(point.clientY - touch.y)) return;
    this.pushPastEdge(dx, scroller);
  }

  /** Adds up a push past an end; a long enough one moves to the month beyond it. */
  private pushPastEdge(dx: number, scroller: HTMLElement | null): void {
    if (!this.canMoveMonth() || dx === 0) return;
    const now = Date.now();

    const direction = dx > 0 ? 1 : -1;
    // Pushing the other way withdraws the offer of the month at the far end.
    if (this.edgeArmed() === -direction) this.edgeArmed.set(null);
    const atStart = !scroller || this.atStart(scroller);
    const atEnd = !scroller || this.atEnd(scroller);
    if (direction === 1 ? !atEnd : !atStart) {
      // Still scrolling through the month itself.
      this.edgePull = 0;
      return;
    }

    if (now - this.lastPullAt > EDGE_IDLE_MS || Math.sign(this.edgePull) === -direction) {
      this.edgePull = 0;
    }
    this.lastPullAt = now;
    this.edgePull += dx;
    if (Math.abs(this.edgePull) < EDGE_PULL_THRESHOLD) return;

    this.reachEdge(direction);
  }

  /** Month view only, one move at a time, and never in the middle of resizing the days. */
  private canMoveMonth(): boolean {
    return (
      this.zoom() === 'month' &&
      !this.loading() &&
      !this.edgeLoading() &&
      !this.resizing() &&
      Date.now() >= this.cooldownUntil
    );
  }

  private atStart(scroller: HTMLElement): boolean {
    return scroller.scrollLeft <= 1;
  }

  private atEnd(scroller: HTMLElement): boolean {
    return scroller.scrollLeft + scroller.clientWidth >= scroller.scrollWidth - 1;
  }

  /**
   * Two steps, so a stray scroll never changes month: reaching an end first offers the month beyond
   * it with an arrow; reaching the same end again moves there.
   */
  private reachEdge(direction: 1 | -1): void {
    if (!this.canMoveMonth()) return;
    this.edgePull = 0;
    // The rest of the same flick must not count as the second scroll.
    this.cooldownUntil = Date.now() + EDGE_COOLDOWN_MS;
    if (this.edgeArmed() === direction) {
      this.moveMonth(direction);
      return;
    }
    this.edgeArmed.set(direction);
    this.announcement.set(`Scroll again or press the arrow to go to ${this.armedLabel()}.`);
  }

  /** The arrow was pressed: a deliberate choice, so no waiting. */
  protected goToArmed(): void {
    const direction = this.edgeArmed();
    if (direction === null || this.loading() || this.edgeLoading()) return;
    this.cooldownUntil = Date.now() + EDGE_COOLDOWN_MS;
    this.moveMonth(direction);
  }

  private moveMonth(direction: 1 | -1): void {
    this.edgeArmed.set(null);
    this.step(direction === 1 ? 'next' : 'prev');
    const label = windowLabel(this.zoom(), this.window());
    this.edgeLoading.set(label);
    this.announcement.set(`Showing ${label}.`);
    this.land(direction, false);
  }

  /**
   * Scrolls the month just moved to so the move reads as one continuous scroll: forward lands on
   * its first days, back on its last. `done` once the month's own bars have drawn.
   */
  private land(direction: 1 | -1, done: boolean): void {
    this.landing = done ? null : direction;
    afterNextRender(
      () => {
        const scroller = this.scroller()?.nativeElement;
        if (!scroller) return;
        scroller.scrollLeft = direction === 1 ? 0 : scroller.scrollWidth;
        // Placed here, not scrolled here by the viewer: this must not count as reaching an end.
        this.lastScroll = { scroller, left: scroller.scrollLeft };
        this.measure(scroller);
      },
      { injector: this.injector },
    );
  }

  /* ----- Arrows to tasks scrolled out of view ----- */

  private measure(scroller: HTMLElement): void {
    const next = {
      left: scroller.scrollLeft,
      width: scroller.clientWidth,
      total: scroller.scrollWidth,
    };
    const now = this.viewport();
    if (next.left !== now.left || next.width !== now.width || next.total !== now.total) {
      this.viewport.set(next);
    }
  }

  /** Scrolls a bar that is out of view back into it, with a little room before its start. */
  protected jumpTo(bar: ApiTimelineBar, event: Event): void {
    event.stopPropagation();
    const scroller = this.scroller()?.nativeElement;
    const geometry = barGeometry(bar, this.range());
    if (!scroller || !geometry) return;
    const start = (geometry.left / 100) * scroller.scrollWidth;
    scroller.scrollTo({ left: Math.max(0, start - 32), behavior: 'smooth' });
  }

  /* ----- Working on tasks ----- */

  protected edit(bar: ApiTimelineBar): void {
    this.editingTaskId.set(bar.id);
  }

  protected edited(): void {
    this.reload(true);
  }

  /**
   * A click on an empty part of a row opens the new-task popup, starting on the day under the
   * pointer, in the row's project. Clicks on a bar are the bar's own.
   */
  protected addAt(event: MouseEvent, group: ApiTimelineGroup): void {
    if ((event.target as HTMLElement).closest('app-timeline-bar, .jump')) return;
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    if (!rect.width) return;
    const day = xToDate(((event.clientX - rect.left) / rect.width) * 100, this.range());
    this.tasksStore.creating.set({
      // A group without a project is the Inbox, which the popup takes as null.
      projectId: group.projectId ?? this.projectId(),
      scheduledDate: day,
    });
  }

  /**
   * Ticks or unticks a task at once. The save waits until the user stops clicking (see
   * CompletionSaver); ticking it back, or a failure, puts the bar back as it was.
   */
  protected toggleDone(bar: ApiTimelineBar): void {
    if (this.busyIds().has(bar.id)) return;
    if (!this.beforeTick.has(bar.id)) {
      this.beforeTick.set(bar.id, { isDone: bar.isDone, isOverdue: bar.isOverdue });
    }
    const original = this.beforeTick.get(bar.id)!;
    const done = !bar.isDone;
    this.updateBar(bar.id, { isDone: done, isOverdue: done ? false : original.isOverdue });
    const restore = () => {
      this.beforeTick.delete(bar.id);
      this.updateBar(bar.id, original);
    };

    this.completion.set(bar.id, done, bar.isDone, {
      sending: () => this.setBusy(bar.id, true),
      finished: () => this.setBusy(bar.id, false),
      cancelled: restore,
      saved: () => {
        this.beforeTick.delete(bar.id);
        // TaskService.update tells the rest of the app (dashboard, streaks) about the change.
        this.announcement.set(`“${bar.title}” marked ${done ? 'done' : 'not done'}.`);
        // Completed tasks may be hidden, and a repeating task makes its next occurrence.
        this.reload(true);
      },
      failed: (error) => {
        restore();
        this.announcement.set(`“${bar.title}” was not changed.`);
        if (notDueAvailableOn(error)) this.toast.info(mapTaskError(error).message);
        else this.toast.error(`Couldn't update “${bar.title}”. Please try again.`);
      },
    });
  }

  /** Takes the bar off at once; a failure or Undo puts it back. */
  protected archive(bar: ApiTimelineBar): void {
    const before = this.data();
    if (!before) return;
    const after: ApiTimeline = {
      ...before,
      projects: before.projects
        .map((group) => ({ ...group, bars: group.bars.filter((item) => item.id !== bar.id) }))
        .filter((group) => group.bars.length > 0),
    };

    this.archiveUndo.archive(
      { kind: 'task', id: bar.id, name: bar.title },
      {
        apply: () => {
          this.data.set(after);
          this.announcement.set(`“${bar.title}” was archived.`);
        },
        rollback: () => {
          // Only put the bar back if nothing has replaced the timeline since, e.g. a reload.
          if (this.data() === after) this.data.set(before);
          else this.reload(true);
        },
      },
    );
  }

  private updateBar(id: number, changes: Partial<ApiTimelineBar>): void {
    this.data.update(
      (data) =>
        data && {
          ...data,
          projects: data.projects.map((group) => ({
            ...group,
            bars: group.bars.map((item) => (item.id === id ? { ...item, ...changes } : item)),
          })),
        },
    );
  }

  private setBusy(id: number, busy: boolean): void {
    this.busyIds.update((ids) => {
      const next = new Set(ids);
      if (busy) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  /* ----- Resizing the day columns ----- */

  protected startDayResize(): void {
    this.resizing.set(true);
    this.dragStart = this.currentDayWidth();
  }

  /** `index` is the day whose right edge is being dragged. */
  protected resizeDays(dx: number, index: number): void {
    this.setDayWidth(dayWidthForDrag(this.dragStart, dx, index, this.dayLimits()));
  }

  protected stepDays(step: ResizeStep): void {
    const limits = this.dayLimits();
    const width =
      step === 'min'
        ? limits.min
        : step === 'max'
          ? limits.max
          : clampWidth(this.currentDayWidth() + step * RESIZE_STEP[this.zoom()], limits);
    this.setDayWidth(width);
    this.saveLayout();
  }

  protected resetDays(): void {
    this.setDayWidth(null);
    this.saveLayout();
  }

  /** A drag only saves once it ends, not on every move. */
  protected endResize(): void {
    this.resizing.set(false);
    this.saveLayout();
  }

  private setDayWidth(width: number | null): void {
    const zoom = this.zoom();
    this.dayWidths.update((widths) => ({ ...widths, [zoom]: width }));
  }

  /** One day as drawn; while days fit the screen, that is the grid's width shared out. */
  private currentDayWidth(): number {
    const strip = this.dayStrip()?.nativeElement.getBoundingClientRect().width ?? 0;
    const width = this.dayWidth() ?? strip / dayCount(this.range());
    return clampWidth(width, this.dayLimits());
  }

  private saveLayout(): void {
    saveTimelineLayout({ dayWidth: this.dayWidths() });
  }

  /* ----- Helpers ----- */

  protected groupName(group: ApiTimelineGroup): string {
    return group.projectName ?? 'Inbox';
  }

  /** The timeline API sends colors but not icons, so the icon comes from the projects store. */
  protected groupIcon(group: ApiTimelineGroup): string | null {
    return group.projectId === null
      ? null
      : (this.projectsStore.byId(group.projectId)?.icon ?? null);
  }

  protected groupKey(group: ApiTimelineGroup): string {
    return group.projectId === null ? 'inbox' : String(group.projectId);
  }

  private errorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse && error.status === 404) return TIMELINE_PROJECT_GONE;
    return mapTaskError(error).message;
  }

  /** Today in the user's timezone, the day the server marks overdue tasks against. */
  private todayInUserZone(): string {
    return instantToDate(
      new Date().toISOString(),
      userTimeZone(this.session.currentUser()?.timezone),
    );
  }
}
