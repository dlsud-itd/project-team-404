import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, finalize, map } from 'rxjs';
import { SessionService } from '../../../features/auth/session/session.service';
import { TasksStore } from '../../../features/tasks/shared/state/tasks.store';
import type { Task } from '../../../features/tasks/shared/types/task.types';
import { SearchBox } from '../../../features/search/components/search-box/search-box';
import { NewTaskDialog } from '../../../features/tasks/task-crud/components/new-task-dialog/new-task-dialog';
import { ThemeSwitcher } from '../theme-switcher/theme-switcher';

/** The bar above every signed-in page: search and account actions. */
@Component({
  selector: 'app-top-bar',
  imports: [RouterLink, NewTaskDialog, SearchBox, ThemeSwitcher],
  templateUrl: './top-bar.html',
  styleUrl: './top-bar.scss',
  host: {
    '(document:click)': 'closeFocusMenuOnOutside($event)',
    '(document:keydown.escape)': 'closeFocusMenu()',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TopBar {
  protected readonly session = inject(SessionService);
  protected readonly tasksStore = inject(TasksStore);
  private readonly router = inject(Router);

  protected readonly loggingOut = signal(false);
  protected readonly menuOpen = signal(false);
  protected readonly focusMenuOpen = signal(false);
  protected readonly focusViews = [
    {
      id: 'today',
      label: 'Today',
      description: 'What needs attention now',
      query: { tab: 'today', due: 'today' },
    },
    {
      id: 'upcoming',
      label: 'Upcoming',
      description: 'Plan what comes next',
      query: { tab: 'upcoming', taskView: 'list', due: 'after-today' },
    },
    {
      id: 'overdue',
      label: 'Overdue',
      description: 'Catch up on past-due tasks',
      query: { tab: 'overdue', due: 'overdue' },
    },
    {
      id: 'completed',
      label: 'Completed',
      description: 'Celebrate today’s wins',
      query: { tab: 'completed', taskView: 'list' },
    },
  ] as const;

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );
  private readonly path = computed(() => this.url().split(/[?#]/)[0]);

  protected readonly onHome = computed(() => this.path() === '/home');
  protected readonly activeFocus = computed(() => {
    if (!this.onHome()) return null;
    const tab: unknown = this.router.parseUrl(this.url()).queryParams['tab'];
    return typeof tab === 'string' && this.focusViews.some((view) => view.id === tab) ? tab : null;
  });
  protected readonly onTaskPage = computed(() => {
    if (!this.onHome()) return false;
    const tab: unknown = this.router.parseUrl(this.url()).queryParams['tab'];
    return tab !== 'projects';
  });

  protected readonly initial = computed(
    () => this.session.currentUser()?.username?.charAt(0).toUpperCase() ?? '',
  );

  protected showTask(task: Task): void {
    if (this.path().startsWith('/projects/')) {
      void this.router.navigate(['/projects', task.projectId, 'tasks']);
      return;
    }

    void this.router.navigate(['/home'], {
      queryParams: { tab: 'tasks', project: task.projectId },
    });
  }

  protected toggleFocusMenu(): void {
    this.focusMenuOpen.update((open) => !open);
  }

  protected closeFocusMenu(): void {
    this.focusMenuOpen.set(false);
  }

  protected closeFocusMenuOnOutside(event: Event): void {
    const target = event.target;
    if (!(target instanceof Element) || !target.closest('.focus-nav')) this.closeFocusMenu();
  }

  protected logout(): void {
    if (this.loggingOut()) return;
    this.loggingOut.set(true);
    this.session
      .logout()
      .pipe(finalize(() => this.loggingOut.set(false)))
      .subscribe(() => void this.router.navigateByUrl('/login'));
  }
}
