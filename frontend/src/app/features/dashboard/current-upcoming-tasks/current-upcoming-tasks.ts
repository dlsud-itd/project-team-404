import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  type OnInit,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ViewAllLink } from '../../../shared/components/view-all-link/view-all-link';
import { SessionService } from '../../auth/session/session.service';
import { SettingsStore } from '../../settings/state/settings.store';
import type { Task } from '../../tasks/shared/types/task.types';
import { instantToDate, userTimeZone } from '../../tasks/task-scheduling/utils/date-format.util';
import {
  DASHBOARD_NOW,
  DashboardService,
  mapDashboardError,
} from '../shared/services/dashboard.service';
import { DEFAULT_UPCOMING_DAYS } from '../shared/types/dashboard.types';
import { TaskGroup } from './components/task-group/task-group';
import { groupByDay, limitGroups } from './utils/group-by-day.util';

type LoadState = 'loading' | 'ready' | 'error';
type TaskWindow = 'all' | 'today' | 'upcoming';

/** Open tasks due today, tomorrow and later this week, on the dashboard. */
@Component({
  selector: 'app-current-upcoming-tasks',
  imports: [TaskGroup, ViewAllLink],
  templateUrl: './current-upcoming-tasks.html',
  styleUrl: './current-upcoming-tasks.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CurrentUpcomingTasks implements OnInit {
  /** How many days after today to include. */
  readonly days = input(DEFAULT_UPCOMING_DAYS);
  /** The dashboard can show today and future tasks in separate widgets. */
  readonly mode = input<TaskWindow>('all');

  private readonly dashboard = inject(DashboardService);
  private readonly session = inject(SessionService);
  private readonly settings = inject(SettingsStore);
  private readonly now = inject(DASHBOARD_NOW);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loadState = signal<LoadState>('loading');
  protected readonly error = signal<string | null>(null);
  private readonly tasks = signal<Task[]>([]);
  /** Every matching task according to the server, including ones it left out. */
  private readonly serverTotal = signal(0);
  /** When the tasks were last requested; reset on every load so "today" never goes stale. */
  private readonly loadedAt = signal(new Date(0));

  /** Today in the user's timezone, the same "today" the server used. */
  private readonly today = computed(() =>
    instantToDate(
      this.loadedAt().toISOString(),
      userTimeZone(this.session.currentUser()?.timezone),
    ),
  );
  private readonly selectedGroups = computed(() => {
    const groups = groupByDay(this.tasks(), this.today());
    switch (this.mode()) {
      case 'today':
        return groups.filter((group) => group.key === 'today');
      case 'upcoming':
        return groups.filter((group) => group.key !== 'today');
      default:
        return groups;
    }
  });
  /** Today's and Upcoming's groups are capped independently, even when shown together. */
  protected readonly groups = computed(() => {
    const groups = this.selectedGroups();
    if (this.mode() === 'today') return limitGroups(groups, this.settings.todayLimit());
    if (this.mode() === 'upcoming') return limitGroups(groups, this.settings.upcomingLimit());
    return [
      ...limitGroups(
        groups.filter((group) => group.key === 'today'),
        this.settings.todayLimit(),
      ),
      ...limitGroups(
        groups.filter((group) => group.key !== 'today'),
        this.settings.upcomingLimit(),
      ),
    ];
  });
  protected readonly shown = computed(() => countTasks(this.groups()));
  /** All tasks in the window: the server's total, less any it sent that fall outside the groups. */
  protected readonly total = computed(() => {
    const grouped = countTasks(this.selectedGroups());
    return Math.max(grouped, this.serverTotal() - (this.tasks().length - grouped));
  });
  protected readonly heading = computed(() => {
    switch (this.mode()) {
      case 'today':
        return 'Today';
      case 'upcoming':
        return 'Upcoming';
      default:
        return 'Current & Upcoming';
    }
  });
  protected readonly viewAllQuery = computed(() => {
    switch (this.mode()) {
      case 'today':
        return { tab: 'today', due: 'today' };
      case 'upcoming':
        return { tab: 'upcoming', due: 'after-today' };
      default:
        return { tab: 'tasks' };
    }
  });
  protected readonly viewAllNoun = computed(() => {
    switch (this.mode()) {
      case 'today':
        return 'tasks due today';
      case 'upcoming':
        return 'upcoming tasks';
      default:
        return 'current and upcoming tasks';
    }
  });

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loadState.set('loading');
    this.error.set(null);
    this.loadedAt.set(this.now());
    this.dashboard
      .currentUpcoming(this.days())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ tasks, total }) => {
          this.tasks.set(tasks);
          this.serverTotal.set(total);
          this.loadState.set('ready');
        },
        error: (error: unknown) => {
          this.error.set(mapDashboardError(error).message);
          this.loadState.set('error');
        },
      });
  }
}

function countTasks(groups: readonly { tasks: readonly unknown[] }[]): number {
  return groups.reduce((sum, group) => sum + group.tasks.length, 0);
}
