import { ChangeDetectionStrategy, Component } from '@angular/core';
import { StreakPet } from '../streak-pet/streak-pet';
import { DailyStreakCard } from '../daily-streak/daily-streak-card';

/** The signed-in user's Streak page at /streak. */
@Component({
  selector: 'app-dashboard-page',
  imports: [DailyStreakCard, StreakPet],
  templateUrl: './dashboard-page.html',
  styleUrl: './dashboard-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardPage {}
