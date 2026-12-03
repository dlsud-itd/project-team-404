import { ChangeDetectionStrategy, Component } from '@angular/core';
import { CurrentUpcomingTasks } from '../current-upcoming-tasks/current-upcoming-tasks';
import { OverdueTasks } from '../overdue-tasks/overdue-tasks';

@Component({
  selector: 'app-dashboard-overview',
  imports: [CurrentUpcomingTasks, OverdueTasks],
  template: `
    <main class="page">
      <header class="heading">
        <div>
          <p class="eyebrow">YOUR DAY, AT A GLANCE</p>
          <h1>Dashboard</h1>
          <p class="description">See what needs attention today and what’s coming next.</p>
        </div>
      </header>

      <div class="widgets">
        <section class="widget" aria-label="Tasks due today">
          <app-current-upcoming-tasks mode="today" [days]="1" />
        </section>
        <section class="widget" aria-label="Upcoming tasks">
          <app-current-upcoming-tasks mode="upcoming" />
        </section>
        <section class="widget overdue" aria-label="Overdue tasks">
          <app-overdue-tasks />
        </section>
      </div>
    </main>
  `,
  styles: `
    :host {
      display: block;
    }
    .page {
      max-width: 76rem;
      margin: 0 auto;
      padding: 2rem 1.5rem 4rem;
    }
    .heading {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 1rem;
      margin-bottom: 1.5rem;
    }
    .eyebrow {
      margin: 0 0 0.375rem;
      color: var(--theme-primary);
      font-size: var(--text-xs);
      font-weight: 700;
      letter-spacing: 0.1em;
    }
    h1 {
      margin: 0;
      font-size: var(--text-title);
      font-weight: 650;
    }
    .description {
      margin: 0.375rem 0 0;
      color: var(--ink-muted);
      font-size: var(--text-base);
    }
    .widgets {
      display: grid;
      /* Today, Upcoming and Overdue side by side. */
      grid-template-columns: repeat(3, minmax(0, 1fr));
      align-items: start;
      gap: 1rem;
    }
    .widget {
      min-width: 0;
      padding: 1rem;
      border: 1px solid var(--divider);
      border-radius: 0.875rem;
      background: var(--theme-surface);
      box-shadow: var(--elevation-1);
    }
    /* Three columns get cramped on tablets: two, with Overdue below. */
    @media (max-width: 1100px) {
      .widgets {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
    @media (max-width: 760px) {
      .page {
        padding: 1.5rem 1rem 3rem;
      }
      .widgets {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardOverview {}
