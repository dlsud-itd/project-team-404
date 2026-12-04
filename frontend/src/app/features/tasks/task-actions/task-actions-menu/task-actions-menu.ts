import { NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { ProjectService } from '../../../projects/project-crud/services/project.service';
import { ProjectsStore } from '../../../projects/shared/state/projects.store';
import type { Project } from '../../../projects/shared/types/project.types';
import { sortDashboardProjects } from '../../../home/sidebar/sort-dashboard-projects.util';
import { PrioritiesStore } from '../../../settings/state/priorities.store';
import { StatusesStore } from '../../../settings/state/statuses.store';
import { LabelService, type Label } from '../../task-organization/services/label.service';
import { TaskSchedulingService } from '../../task-scheduling/services/task-scheduling.service';
import { STATUS_CATEGORIES, statusColor } from '../../../settings/types/settings.types';
import { RescheduleCalendar } from '../reschedule-calendar/reschedule-calendar';
import { TaskActionsService } from '../task-actions.service';
import type { RescheduleChoice, TaskActionHooks, TaskActionTarget } from '../task-actions.types';
import { postponeLabel, rescheduleTarget, shortDayLabel } from '../utils/reschedule-date.util';

type Panel = 'root' | 'status' | 'priority' | 'labels' | 'move' | 'reschedule';

/** Shows a search field in "Move to" once the list is longer than this. */
const PROJECT_SEARCH_THRESHOLD = 8;

/**
 * The task actions menu: Edit, Change status, Priority, Labels, Move to, Reschedule and Archive,
 * with a panel for each choice list. TaskActionsService opens it as a popover, or a bottom sheet on small screens.
 */
@Component({
  selector: 'app-task-actions-menu',
  imports: [NgTemplateOutlet, RescheduleCalendar],
  templateUrl: './task-actions-menu.html',
  styleUrl: './task-actions-menu.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(keydown)': 'onKeydown($event)', '(pointerover)': 'followPointer($event)' },
})
export class TaskActionsMenu {
  readonly target = input.required<TaskActionTarget>();
  readonly hooks = input<TaskActionHooks>({});
  /** Opened as a bottom sheet (small or touch screens) rather than a popover. */
  readonly sheet = input(false);
  readonly closed = output<void>();

  private readonly actions = inject(TaskActionsService);
  private readonly statusesStore = inject(StatusesStore);
  private readonly projectsStore = inject(ProjectsStore);
  private readonly projectService = inject(ProjectService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly prioritiesStore = inject(PrioritiesStore);
  private readonly labelsApi = inject(LabelService);
  private readonly scheduling = inject(TaskSchedulingService);

  /** Where Postpone would move a repeating task, fetched when the Reschedule panel opens. */
  protected readonly postpone = signal<
    { state: 'idle' | 'loading' | 'ended' | 'error' } | { state: 'ready'; label: string }
  >({ state: 'idle' });
  /** "Tomorrow", "Mon, Dec 7" or "Jan 15" by repeat; the date loads when the panel opens. */
  protected readonly postponeHint = computed(() => {
    const postpone = this.postpone();
    switch (postpone.state) {
      case 'ready':
        return postpone.label;
      case 'ended':
        return 'No later repeat';
      case 'loading':
        return '…';
      default:
        return 'Next repeat';
    }
  });

  protected readonly panel = signal<Panel>('root');
  protected readonly projectQuery = signal('');

  protected readonly currentStatus = computed(() => {
    const status = this.statusesStore.byId(this.target().statusId);
    if (this.target().isDone && status?.category !== 'complete') {
      return this.statusesStore.defaultFor('complete') ?? status;
    }
    return status;
  });
  protected readonly currentStatusId = computed(
    () => this.currentStatus()?.id ?? this.target().statusId,
  );
  protected readonly statusGroups = computed(() =>
    STATUS_CATEGORIES.map((category) => ({
      ...category,
      statuses: this.statusesStore.byCategory(category.value),
    })).filter((group) => group.statuses.length),
  );
  protected readonly statusesLoaded = this.statusesStore.loaded;
  protected readonly statusColor = statusColor;

  protected readonly priorityLevels = this.prioritiesStore.levels;
  protected readonly currentPriority = computed(() => {
    const id = this.target().priorityId;
    return id == null ? undefined : this.prioritiesStore.byId(id);
  });

  /** Every active label, once the Labels panel has loaded them. */
  protected readonly allLabels = signal<readonly Label[] | null>(null);
  /** The label ids on the task as last saved; null until known. */
  private readonly savedLabelIds = signal<readonly number[] | null>(null);
  /** The ticked labels, ahead of the save while one is in flight. */
  protected readonly selectedLabelIds = signal<ReadonlySet<number>>(new Set());
  protected readonly labelsSaving = signal(false);
  protected readonly labelsError = signal(false);
  /** Labels changed while the menu was open; the view refreshes once when it closes. */
  private labelsChanged = false;
  protected readonly labelCount = computed(() => {
    const ids = this.savedLabelIds() ?? this.target().labelIds;
    return ids ? ids.length : null;
  });

  /** Other active projects, most recently opened first. */
  private readonly otherProjects = computed(() =>
    sortDashboardProjects(
      this.projectsStore
        .active()
        .filter((project) => project.projectId !== this.target().projectId),
      'recent',
    ),
  );
  protected readonly showProjectSearch = computed(
    () => this.otherProjects().length > PROJECT_SEARCH_THRESHOLD,
  );
  protected readonly projects = computed(() => {
    const query = this.projectQuery().trim().toLowerCase();
    return query
      ? this.otherProjects().filter((project) =>
          this.projectName(project).toLowerCase().includes(query),
        )
      : this.otherProjects();
  });
  protected readonly projectsLoading = computed(
    () => !this.projectsStore.loaded() && this.projectsStore.loading(),
  );

  protected readonly days = computed(() => {
    const today = this.actions.today();
    const weekday = (date: string) => shortDayLabel(date).split(',')[0];
    return {
      today: weekday(today),
      tomorrow: weekday(rescheduleTarget('tomorrow', today)),
      nextWeek: shortDayLabel(rescheduleTarget('next-week', today)),
    };
  });

  constructor() {
    afterNextRender(() => this.focusFirst());
    inject(DestroyRef).onDestroy(() => {
      if (this.labelsChanged) this.hooks().changed?.();
    });
  }

  /** Escape steps back out of a panel, then closes the menu. */
  escape(): void {
    if (this.panel() === 'root') this.closed.emit();
    else this.go('root');
  }

  protected projectName(project: Project): string {
    return project.isInbox ? 'Inbox' : project.name;
  }

  protected go(panel: Panel): void {
    const from = this.panel();
    this.panel.set(panel);
    this.calendarOpen.set(false);
    this.projectQuery.set('');
    if (panel === 'status') this.statusesStore.ensureLoaded().subscribe({ error: () => undefined });
    if (panel === 'labels') this.loadLabels();
    if (panel === 'reschedule') this.loadPostponeDate();
    if (panel === 'move' && !this.projectsStore.loaded() && !this.projectsStore.loading()) {
      this.projectService.refresh().subscribe({ error: () => undefined });
    }
    afterNextRender(
      () => {
        // Coming back to the main list puts focus on the row that opened the panel.
        const back =
          panel === 'root' ? this.host.querySelector<HTMLElement>(`[data-panel="${from}"]`) : null;
        if (back) back.focus();
        else this.focusFirst();
      },
      { injector: this.injector },
    );
  }

  protected edit(): void {
    this.actions.edit(this.target(), this.hooks());
  }

  protected setStatus(statusId: number): void {
    this.closed.emit();
    this.actions.setStatus(this.target(), statusId, this.hooks());
  }

  protected setPriority(priorityId: number): void {
    this.closed.emit();
    this.actions.setPriority(this.target(), priorityId, this.hooks());
  }

  /** Ticks or unticks a label and saves at once; the menu stays open for more changes. */
  protected toggleLabel(labelId: number): void {
    const saved = this.savedLabelIds();
    if (saved === null || this.labelsSaving()) return;
    const next = new Set(this.selectedLabelIds());
    const added = !next.has(labelId);
    if (added) next.add(labelId);
    else next.delete(labelId);
    const labelName = this.allLabels()?.find((label) => label.labelId === labelId)?.name;
    this.selectedLabelIds.set(next);
    this.labelsSaving.set(true);
    this.actions.setLabels(this.target(), saved, [...next]).subscribe({
      next: (labels) => {
        const ids = labels.map((label) => label.labelId);
        this.savedLabelIds.set(ids);
        this.selectedLabelIds.set(new Set(ids));
        this.labelsChanged = true;
        this.labelsSaving.set(false);
        this.actions.labelsUpdated(this.target(), added, labelName);
      },
      error: (error: unknown) => {
        this.selectedLabelIds.set(new Set(saved));
        this.labelsSaving.set(false);
        this.actions.labelsFailed(this.target(), error);
      },
    });
  }

  private loadPostponeDate(): void {
    const state = this.postpone().state;
    if (!this.target().isRecurring || state === 'loading' || state === 'ready') return;
    this.postpone.set({ state: 'loading' });
    this.scheduling.postponeDate(this.target().taskId).subscribe({
      next: ({ date }) =>
        this.postpone.set({
          state: 'ready',
          label: postponeLabel(date, this.target().recurrence ?? 'weekly', this.actions.today()),
        }),
      // 409: the series ends before another repeat.
      error: (error: unknown) =>
        this.postpone.set({
          state: error instanceof HttpErrorResponse && error.status === 409 ? 'ended' : 'error',
        }),
    });
  }

  private loadLabels(): void {
    this.labelsError.set(false);
    if (this.allLabels() === null) {
      this.labelsApi.list().subscribe({
        next: (labels) => this.allLabels.set(labels),
        error: () => this.labelsError.set(true),
      });
    }
    if (this.savedLabelIds() !== null) return;
    const known = this.target().labelIds;
    if (known) {
      this.savedLabelIds.set(known);
      this.selectedLabelIds.set(new Set(known));
      return;
    }
    // Views that don't carry labels (timeline, dashboard): ask for the task's own.
    this.labelsApi.taskLabels(this.target().taskId).subscribe({
      next: (labels) => {
        const ids = labels.map((label) => label.labelId);
        this.savedLabelIds.set(ids);
        this.selectedLabelIds.set(new Set(ids));
      },
      error: () => this.labelsError.set(true),
    });
  }

  protected moveTo(project: Project): void {
    this.closed.emit();
    this.actions.moveToProject(this.target(), project, this.hooks());
  }

  /** Whether Reschedule shows its calendar, under "Custom date". */
  protected readonly calendarOpen = signal(false);
  protected readonly today = computed(() => this.actions.today());

  /** Opens the calendar under "Custom date" and scrolls it into view, or closes it. */
  protected toggleCalendar(): void {
    this.calendarOpen.update((open) => !open);
    if (!this.calendarOpen()) return;
    afterNextRender(
      () =>
        this.host
          .querySelector('app-reschedule-calendar')
          ?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }),
      { injector: this.injector },
    );
  }

  protected reschedule(choice: RescheduleChoice | { date: string }): void {
    this.closed.emit();
    this.actions.reschedule(this.target(), choice, this.hooks());
  }

  protected archive(): void {
    this.closed.emit();
    this.actions.archive(this.target(), this.hooks());
  }

  /**
   * Focus follows the pointer, so the item under the mouse is the only one highlighted and the
   * arrow keys carry on from there. A search field keeps its focus while the user types.
   */
  protected followPointer(event: PointerEvent): void {
    if (event.pointerType === 'touch') return;
    const item = (event.target as HTMLElement).closest<HTMLElement>('[role^="menuitem"]');
    if (!item || item === document.activeElement || (item as HTMLButtonElement).disabled) return;
    if (document.activeElement?.tagName === 'INPUT') return;
    item.focus({ preventScroll: true });
  }

  /** Arrow keys move between items; Right opens a panel, Left goes back. */
  protected onKeydown(event: KeyboardEvent): void {
    const items = this.items();
    const index = items.indexOf(event.target as HTMLElement);
    const inSearch = (event.target as HTMLElement).tagName === 'INPUT';
    let next: HTMLElement | undefined;
    switch (event.key) {
      case 'ArrowDown':
        next = inSearch ? items[0] : items[(index + 1) % items.length];
        break;
      case 'ArrowUp':
        next = inSearch ? items.at(-1) : items[(index - 1 + items.length) % items.length];
        break;
      case 'Home':
        if (!inSearch) next = items[0];
        break;
      case 'End':
        if (!inSearch) next = items.at(-1);
        break;
      case 'ArrowRight': {
        const panel = (event.target as HTMLElement).dataset['panel'] as Panel | undefined;
        if (panel && this.panel() === 'root') {
          event.preventDefault();
          this.go(panel);
        }
        return;
      }
      case 'ArrowLeft':
        if (!inSearch && this.panel() !== 'root') {
          event.preventDefault();
          this.go('root');
        }
        return;
      default:
        return;
    }
    if (next) {
      event.preventDefault();
      next.focus();
    }
  }

  private items(): HTMLElement[] {
    return [...this.host.querySelectorAll<HTMLElement>('[role^="menuitem"]:not([disabled])')];
  }

  private focusFirst(): void {
    const search = this.host.querySelector<HTMLElement>('input[type="search"]');
    (search ?? this.items()[0])?.focus();
  }
}
