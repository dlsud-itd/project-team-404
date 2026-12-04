import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Logo } from '../logo/logo';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, finalize, map } from 'rxjs';
import { SessionService } from '../../../features/auth/session/session.service';
import { TasksStore } from '../../../features/tasks/shared/state/tasks.store';
import type { Task } from '../../../features/tasks/shared/types/task.types';
import { SearchBox } from '../../../features/search/components/search-box/search-box';
import { NewTaskDialog } from '../../../features/tasks/task-crud/components/new-task-dialog/new-task-dialog';
import { ThemeSwitcher } from '../theme-switcher/theme-switcher';
import { DailyStreakStore } from '../../../features/dashboard/shared/state/daily-streak.store';
import { HpPetFloat } from '../../../features/dashboard/streak-pet/hp-pet-float';

/** The bar above every signed-in page: search and account actions. */
@Component({
  selector: 'app-top-bar',
  imports: [RouterLink, Logo, NewTaskDialog, SearchBox, ThemeSwitcher, HpPetFloat],
  templateUrl: './top-bar.html',
  styleUrl: './top-bar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TopBar {
  protected readonly session = inject(SessionService);
  protected readonly tasksStore = inject(TasksStore);
  protected readonly dailyStreak = inject(DailyStreakStore);
  /** All habit points (HP) earned, for the link to the Habit points page. */
  protected readonly totalHp = computed(() => this.dailyStreak.streak()?.totalPoints ?? 0);
  private readonly router = inject(Router);

  constructor() {
    this.dailyStreak.refresh();
  }

  protected readonly loggingOut = signal(false);
  protected readonly menuOpen = signal(false);

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );
  protected readonly path = computed(() => this.url().split(/[?#]/)[0]);

  protected readonly onHome = computed(() => this.path() === '/home');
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

  protected logout(): void {
    if (this.loggingOut()) return;
    this.loggingOut.set(true);
    this.session
      .logout()
      .pipe(finalize(() => this.loggingOut.set(false)))
      .subscribe(() => void this.router.navigateByUrl('/login'));
  }
}
