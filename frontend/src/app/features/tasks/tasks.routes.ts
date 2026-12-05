import type { Routes } from '@angular/router';

/**
 * Lazy-loaded under /projects/:projectId/tasks; app.routes.ts puts authGuard in front of all of
 * these. The parent route has no component, so :projectId is inherited by every child.
 */
export const TASKS_ROUTES: Routes = [
  {
    path: '',
    title: 'Tasks · HabitFlow',
    loadComponent: () => import('./task-crud/task-list/task-list').then((m) => m.TaskList),
  },
  // New tasks are made, and tasks edited, in popups on the list. Old links to the separate
  // pages land on the project's list.
  { path: 'new', pathMatch: 'full', redirectTo: '' },
  { path: ':taskId/edit', pathMatch: 'full', redirectTo: '' },
];
