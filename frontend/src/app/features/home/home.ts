import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { filter, forkJoin, finalize } from 'rxjs';
import { TopBar, HOME_TABS, type HomeTab, asTab } from '../../shared/components/top-bar/top-bar';
import { SessionService } from '../auth/session/session.service';
import { ProjectService } from '../projects/project-crud/services/project.service';
import { ProjectList as ProjectsPage } from '../projects/project-crud/project-list/project-list';
import { mapTaskError } from '../tasks/task-crud/mappers/task-error.mapper';
import { TaskService } from '../tasks/task-crud/services/task.service';
import { mapProjectError } from '../projects/project-crud/mappers/project-error.mapper';
import { AllTasks } from './board/all-tasks';
import { TasksPage } from './board/tasks-page';
import { StatusColumns } from './board/status-columns';
import { DashboardStore } from './dashboard.store';
import { MiniCalendar } from './sidebar/mini-calendar';
import { PriorityList } from './sidebar/priority-list';
import { ProjectList } from './sidebar/project-list';

const tabIndex = (tab: HomeTab) => HOME_TABS.findIndex((t) => t.id === tab);

// TODO(Sprint 2): move to the Inbox page once it exists.
@Component({
  selector: 'app-home',
  imports: [
    RouterLink,
    TopBar,
    ProjectList,
    PriorityList,
    MiniCalendar,
    StatusColumns,
    AllTasks,
    TasksPage,
    ProjectsPage,
  ],
  providers: [DashboardStore],
  templateUrl: './home.html',
  styleUrl: './home.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Home {
  protected readonly session = inject(SessionService);
  protected readonly store = inject(DashboardStore);
  private readonly route = inject(ActivatedRoute);
  private readonly projects = inject(ProjectService);
  private readonly tasks = inject(TaskService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly composing = signal(false);

  /** The tab on screen. It follows the URL (?tab=…) so refresh and Back keep it. */
  protected readonly tab = signal<HomeTab>('dashboard');
  /** Which side the new panel slides in from; null on first load, so nothing moves. */
  protected readonly slideFrom = signal<'left' | 'right' | null>(null);

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const tab = asTab(params.get('tab'));
      this.show(tab);
      if (tab === 'dashboard' && this.previousTab !== 'dashboard') this.loadDashboard();
      this.previousTab = tab;
    });
    this.tasks.completions
      .pipe(
        filter(({ completedAt }) => completedAt !== null),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ taskId }) => {
        const task = this.store.tasks().find((item) => item.id === taskId);
        if (this.tab() === 'dashboard' && task?.isRecurring) this.refreshRecurringTasks();
      });
  }

  private shown = false;
  private previousTab: HomeTab | null = null;

  private show(tab: HomeTab): void {
    const step = tabIndex(tab) - tabIndex(this.tab());
    // The first tab shown (e.g. after a refresh on ?tab=projects) appears without sliding.
    if (this.shown && step !== 0) this.slideFrom.set(step > 0 ? 'right' : 'left');
    this.shown = true;
    this.tab.set(tab);
  }

  protected loadDashboard(): void {
    this.store.startLoading();
    forkJoin({
      projects: this.projects.refresh(),
      tasks: this.tasks.listAll(),
    })
      .pipe(
        finalize(() => this.store.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ projects, tasks }) => this.store.setData(projects, tasks),
        error: (error: unknown) => {
          const taskError = mapTaskError(error);
          const projectError = mapProjectError(error);
          this.store.fail(
            taskError.message !== 'Something went wrong. Please try again.'
              ? taskError.message
              : projectError.message,
          );
        },
      });
  }

  private refreshRecurringTasks(): void {
    this.tasks
      .listAll()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (tasks) => this.store.setTasks(tasks),
        error: (error: unknown) => this.store.fail(mapTaskError(error).message),
      });
  }

  protected readonly greeting = computed(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good Morning';
    return hour < 18 ? 'Good Afternoon' : 'Good Evening';
  });
}
