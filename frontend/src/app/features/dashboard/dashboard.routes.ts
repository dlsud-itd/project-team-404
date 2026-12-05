import type { Routes } from '@angular/router';

/** Lazy-loaded under /streak; app.routes.ts puts authGuard in front of this route. */
export const DASHBOARD_ROUTES: Routes = [
  {
    path: '',
    title: 'Habit points · HabitFlow',
    loadComponent: () => import('./dashboard-page/dashboard-page').then((m) => m.DashboardPage),
  },
];
