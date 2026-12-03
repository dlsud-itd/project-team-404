import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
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
import { StatusesStore } from '../../../settings/state/statuses.store';
import { STATUS_CATEGORIES } from '../../../settings/types/settings.types';
import { TaskActionsService } from '../task-actions.service';
import type { RescheduleChoice, TaskActionHooks, TaskActionTarget } from '../task-actions.types';
import { rescheduleTarget, shortDayLabel } from '../utils/reschedule-date.util';

type Panel = 'root' | 'status' | 'move' | 'reschedule';

/** Shows a search field in "Move to" once the list is longer than this. */
const PROJECT_SEARCH_THRESHOLD = 8;

/**
 * The task actions menu: Edit, Change status, Move to, Reschedule and Archive, with a panel for
 * each choice list. TaskActionsService opens it as a popover, or a bottom sheet on small screens.
 */
@Component({
  selector: 'app-task-actions-menu',
  imports: [NgTemplateOutlet],
  templateUrl: './task-actions-menu.html',
  styleUrl: './task-actions-menu.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(keydown)': 'onKeydown($event)' },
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

  protected readonly panel = signal<Panel>('root');
  protected readonly projectQuery = signal('');

  protected readonly currentStatus = computed(() =>
    this.statusesStore.byId(this.target().statusId),
  );
  protected readonly statusGroups = computed(() =>
    STATUS_CATEGORIES.map((category) => ({
      ...category,
      statuses: this.statusesStore.byCategory(category.value),
    })).filter((group) => group.statuses.length),
  );
  protected readonly statusesLoaded = this.statusesStore.loaded;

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
    this.projectQuery.set('');
    if (panel === 'status') this.statusesStore.ensureLoaded().subscribe({ error: () => undefined });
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

  protected moveTo(project: Project): void {
    this.closed.emit();
    this.actions.moveToProject(this.target(), project, this.hooks());
  }

  protected reschedule(choice: RescheduleChoice): void {
    this.closed.emit();
    this.actions.reschedule(this.target(), choice, this.hooks());
  }

  protected archive(): void {
    this.closed.emit();
    this.actions.archive(this.target(), this.hooks());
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
