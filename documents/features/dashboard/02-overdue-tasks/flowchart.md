# 02. View Overdue Tasks

**Version:** 1.0.0  
**Created:** 2026-09-24  
**Last Updated:** 2026-12-04

## In simple terms

The dashboard shows incomplete tasks whose end date (`dueDate`) is before the user's local today. The separate deadline field no longer exists. Tasks are ordered by end date, and the dashboard's saved task limit controls how many are shown.

## Flowchart

```mermaid
flowchart TD
    A[Dashboard opens overdue widget] --> B[GET /api/dashboard/overdue-tasks]
    B --> C[Read user's timezone and current time]
    C --> D[Query owned incomplete tasks with dueDate before local today]
    D --> E[Sort by earliest end date]
    E --> F[Apply UI limit and render overdue badges]
```

## Data flow walkthrough

Each numbered item describes one file. Comments explain which tasks qualify as overdue.

### 1. `frontend/src/app/features/dashboard/overdue-tasks/overdue-tasks.ts`

```ts
protected load(): void {
  this.loadedAt.set(this.now());
  // Load overdue tasks and retain the server's total for the count label.
  this.dashboard.overdue().subscribe({
    next: ({ tasks, total }) => {
      this.allTasks.set(tasks);
      this.total.set(total);
      this.loadState.set('ready');
    },
    error: (error: unknown) => this.error.set(mapDashboardError(error).message),
  });
}
```

### 2. `frontend/src/app/features/dashboard/shared/services/dashboard.service.ts`

```ts
// Request open overdue tasks from the dashboard API.
overdue(): Observable<DashboardTaskList> {
  return this.http.get<DashboardTasksResponse>(`${this.baseUrl}/overdue-tasks`).pipe(map(toTaskList));
}
```

### 3. `backend/src/features/dashboard/overdue-tasks/overdue-tasks.routes.ts`

```ts
router.get(
  '/overdue-tasks',
  validateRequest(overdueQueryValidator, 'query', 'Invalid query values'),
  controller.list
);
```

### 4. `backend/src/features/dashboard/overdue-tasks/overdue-tasks.service.ts`

```ts
async list(userId: string) {
  // The user's timezone determines the current local-date boundary.
  const timeZone = (await this.dependencies.findUserTimezone(userId)) ?? 'UTC';
  const tasks = await this.dependencies.listOverdueTasks(userId, this.now());
  return tasks.map(toDashboardTask);
}
```

### 5. `backend/src/features/dashboard/overdue-tasks/db/queries/list-overdue-tasks.query.ts`

```ts
// Exclude done, deleted, and archived tasks; match the end date against local today.
return prisma.task.findMany({
  where: {
    userId,
    isDone: false,
    deletedAt: null,
    archivedAt: null,
    dueDate: { not: null, lt: before },
  },
  orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }, { id: 'asc' }],
});
```

See [tests.md](tests.md) for end-date, timezone, count, and filtering coverage.
