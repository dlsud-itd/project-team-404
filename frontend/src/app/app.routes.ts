import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './features/auth/session/auth.guards';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'HabitFlow',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/landing/landing').then((m) => m.Landing),
  },
  {
    path: 'home',
    title: 'Home · HabitFlow',
    canActivate: [authGuard],
    loadComponent: () => import('./features/home/home').then((m) => m.Home),
  },
  {
    // Signed-in pages outside the home page, which adds the top bar itself. Pages that match
    // none of these fall through to the routes below.
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./shared/components/app-shell/app-shell').then((m) => m.AppShell),
    children: [
      {
        path: 'streak',
        loadChildren: () =>
          import('./features/dashboard/dashboard.routes').then((m) => m.DASHBOARD_ROUTES),
      },
      {
        path: 'dashboard',
        title: 'Dashboard · HabitFlow',
        loadComponent: () =>
          import('./features/dashboard/dashboard-overview/dashboard-overview').then(
            (m) => m.DashboardOverview,
          ),
      },
      {
        path: 'priorities',
        title: 'Priorities · HabitFlow',
        loadComponent: () =>
          import('./features/settings/priorities/priority-settings').then(
            (m) => m.PrioritySettings,
          ),
      },
      {
        path: 'labels',
        title: 'Labels · HabitFlow',
        loadComponent: () =>
          import('./features/settings/labels/label-settings').then((m) => m.LabelSettings),
      },
      {
        path: 'statuses',
        title: 'Statuses · HabitFlow',
        loadComponent: () =>
          import('./features/settings/statuses/status-settings').then((m) => m.StatusSettings),
      },
      {
        // Before 'projects' so the projects routes don't claim these URLs.
        path: 'projects/:projectId/tasks',
        loadChildren: () => import('./features/tasks/tasks.routes').then((m) => m.TASKS_ROUTES),
      },
      {
        path: 'projects',
        loadChildren: () =>
          import('./features/projects/projects.routes').then((m) => m.PROJECTS_ROUTES),
      },
      {
        path: 'archive',
        loadChildren: () =>
          import('./features/archive/archive.routes').then((m) => m.ARCHIVE_ROUTES),
      },
      {
        // The search page was removed; search lives in the top bar.
        path: 'search',
        pathMatch: 'full',
        redirectTo: '/home',
      },
      {
        // Profile and Preferences tabs; /settings/profile is unchanged.
        path: 'settings',
        loadChildren: () =>
          import('./features/settings/settings.routes').then((m) => m.SETTINGS_ROUTES),
      },
    ],
  },
  {
    path: 'forgot-password',
    title: 'Forgot password · HabitFlow',
    loadComponent: () =>
      import('./features/auth/forgot-password/forgot-password').then((m) => m.ForgotPassword),
  },
  {
    path: 'reset-password',
    title: 'Reset password · HabitFlow',
    loadComponent: () =>
      import('./features/auth/reset-password/reset-password').then((m) => m.ResetPassword),
  },
  {
    path: 'login',
    title: 'Log in · HabitFlow',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login/login').then((m) => m.Login),
  },
  {
    path: 'register',
    title: 'Sign up · HabitFlow',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/register/register').then((m) => m.Register),
  },
];
