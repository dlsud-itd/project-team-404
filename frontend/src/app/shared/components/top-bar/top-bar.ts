import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Logo } from '../logo/logo';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, finalize, map } from 'rxjs';
import { SessionService } from '../../../features/auth/session/session.service';
import { TasksStore } from '../../../features/tasks/shared/state/tasks.store';
import { SearchBox } from '../../../features/search/components/search-box/search-box';
import { NewTaskDialog } from '../../../features/tasks/task-crud/components/new-task-dialog/new-task-dialog';
import { ThemeSwitcher } from '../theme-switcher/theme-switcher';
import { DailyStreakStore } from '../../../features/dashboard/shared/state/daily-streak.store';
import { HpPetFloat } from '../../../features/dashboard/streak-pet/hp-pet-float';
import { HpPetNameStore } from '../../../features/dashboard/streak-pet/hp-pet-name.store';
import { TaskActionsService } from '../../../features/tasks/task-actions/task-actions.service';

/** How long the account menu stays open after the pointer leaves it, in ms. */
const MENU_CLOSE_DELAY_MS = 300;

/** The bar above every signed-in page: search and account actions. */
@Component({
  selector: 'app-top-bar',
  host: {
    '(document:click)': 'closeMenuOnOutsideClick($event)',
    '(document:keydown.escape)': 'closeMenuOnEscape()',
  },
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
  /** Whether there's an HP Pet to float yet: adopted, or ready to adopt. */
  protected readonly pet = inject(HpPetNameStore);
  private readonly router = inject(Router);

  constructor() {
    this.dailyStreak.refresh();
    // Opens a task asked for elsewhere (a just-created task, a search result) in its edit popup.
    const actions = inject(TaskActionsService);
    effect(() => {
      const taskId = this.tasksStore.openRequest();
      if (taskId === null) return;
      untracked(() => {
        this.tasksStore.openRequest.set(null);
        actions.edit(
          { taskId, projectId: null, title: '', statusId: null, isDone: false, isRecurring: false },
          { changed: () => this.tasksStore.edits.update((count) => count + 1) },
        );
      });
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.menuCloseTimer));
  }

  protected readonly loggingOut = signal(false);
  protected readonly menuOpen = signal(false);
  /** Closes the account menu a moment after the pointer leaves it. */
  private menuCloseTimer?: ReturnType<typeof setTimeout>;
  private readonly accountMenu = viewChild<ElementRef<HTMLElement>>('account');

  /** The pointer left the avatar and its menu: close it unless the pointer comes back soon. */
  protected scheduleMenuClose(): void {
    clearTimeout(this.menuCloseTimer);
    if (!this.menuOpen()) return;
    this.menuCloseTimer = setTimeout(() => this.menuOpen.set(false), MENU_CLOSE_DELAY_MS);
  }

  protected cancelMenuClose(): void {
    clearTimeout(this.menuCloseTimer);
  }

  /** A click anywhere outside the avatar and its menu closes it. */
  protected closeMenuOnOutsideClick(event: MouseEvent): void {
    if (!this.menuOpen()) return;
    const account = this.accountMenu()?.nativeElement;
    if (account && !account.contains(event.target as Node)) this.menuOpen.set(false);
  }

  /** Escape closes the menu and puts focus back on the avatar. */
  protected closeMenuOnEscape(): void {
    if (!this.menuOpen()) return;
    this.menuOpen.set(false);
    this.accountMenu()?.nativeElement.querySelector<HTMLElement>('.avatar')?.focus();
  }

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

  protected logout(): void {
    if (this.loggingOut()) return;
    this.loggingOut.set(true);
    this.session
      .logout()
      .pipe(finalize(() => this.loggingOut.set(false)))
      .subscribe(() => void this.router.navigateByUrl('/login'));
  }
}
