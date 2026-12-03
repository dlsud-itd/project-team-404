import { ChangeDetectionStrategy, Component } from '@angular/core';
import { CurrentUpcomingTasks } from '../current-upcoming-tasks/current-upcoming-tasks';
import { OverdueTasks } from '../overdue-tasks/overdue-tasks';
import { StreakPet } from '../streak-pet/streak-pet';
import { DailyStreakCard } from '../daily-streak/daily-streak-card';

/** The signed-in user's Streak page at /streak. */
@Component({
  selector: 'app-dashboard-page',
  imports: [StreakPet, DailyStreakCard, CurrentUpcomingTasks, OverdueTasks],
  templateUrl: './dashboard-page.html',
  styleUrl: './dashboard-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardPage {}
