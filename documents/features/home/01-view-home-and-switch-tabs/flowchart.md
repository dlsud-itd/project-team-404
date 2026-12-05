# 01. View Home and Switch Tabs

**Version:** 1.0.0  
**Created:** 2026-09-24  
**Last Updated:** 2026-12-05

## In simple terms

After signing in, Home opens on the Inbox task section. The person can navigate among task sections or open Projects from the sidebar. The selected section is written to the URL; the Dashboard is a separate page.

The all-Tasks and Inbox List views include a collapsible Completed section beneath open tasks. The sidebar calendar marks dates with pending, completed, or overdue tasks and can open a selected date in Tasks.

## Flowchart

```mermaid
flowchart TD
    A[Person opens /home] --> B[Auth guard restores session]
    B --> C[Read ?tab= from URL]
    C --> D{Section}
    D -- Projects --> E[Show project cards]
    D -- Inbox or task section --> F[Show Tasks page and selected section]
    E --> G[Keep section in URL state]
    F --> G
    B --> H[Load sidebar calendar task markers]
    H --> I[Select a date to filter Tasks]
```

## Data flow walkthrough

The Home route is authenticated. Its query parameter selects a task section or the Projects page; the Dashboard has its own route.

### 1. `frontend/src/app/app.routes.ts`

```ts
{
  path: 'home',
  // Only a restored signed-in session can enter Home.
  canActivate: [authGuard],
  loadComponent: () => import('./features/home/home').then((m) => m.Home),
}
```

### 2. `frontend/src/app/features/home/home.ts`

```ts
// Keep the selected Home section in sync with the URL.
this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
  const requested = params.get('tab');
  this.section.set(
    HOME_SECTIONS.find((section) => section === requested) ?? 'inbox'
  );
});
```

### 3. `frontend/src/app/features/home/home.html`

```html
@if (section() === 'projects') {
<app-projects-page />
} @else {
<app-tasks-page />
}
```

The Tasks and Projects pages reuse their feature components and APIs. The sidebar provides section navigation and the separate Dashboard page provides its own overview. See [tests.md](tests.md).
