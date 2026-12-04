import type { Routes } from '@angular/router';

/** Lazy-loaded under /projects; app.routes.ts puts authGuard in front of all of these. */
export const PROJECTS_ROUTES: Routes = [
  // The project list lives on the Projects page of Home. Its drag-to-reorder used to
  // be a separate Organize view; old links to it land on the same page.
  { path: '', pathMatch: 'full', redirectTo: '/home?tab=projects' },
  { path: 'organize', pathMatch: 'full', redirectTo: '/home?tab=projects' },
  // New projects are made in a popup on that tab.
  { path: 'new', pathMatch: 'full', redirectTo: '/home?tab=projects' },
  // Projects are edited in a popup; old links to the separate edit page land on the list.
  { path: ':projectId/edit', pathMatch: 'full', redirectTo: '/home?tab=projects' },
];
