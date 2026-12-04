# 02. View Overdue Tasks

**Version:** 1.0.0  
**Created:** 2026-09-24  
**Last Updated:** 2026-11-25

## In simple terms

The dashboard shows open tasks whose deadlines have passed. HabitFlow compares deadlines with the user's current date, sorts the oldest deadline first, and caps the visible list using the saved task limit. The browser sends its current timestamp as `asOf` so browser clock simulation tools can move this read-only dashboard calculation forward or backward. Requests without `asOf` use the API server's clock.

## Flowchart

```mermaid
flowchart TD
    A[Dashboard opens overdue widget] --> B[GET /api/dashboard/overdue-tasks]
    B --> C[Read user's timezone and asOf timestamp, or server time]
    C --> D[Query owned open tasks with past deadlines]
    D --> E[Sort oldest deadline first]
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
// Request open overdue tasks using the browser's current time.
overdue(): Observable<DashboardTaskList> {
  const params = new HttpParams().set('asOf', this.now().toISOString());
  return this.http.get<DashboardTasksResponse>(`${this.baseUrl}/overdue-tasks`, { params }).pipe(map(toTaskList));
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
  // The user's timezone determines the current local date/time boundary.
  const timeZone = (await this.dependencies.findUserTimezone(userId)) ?? 'UTC';
  const tasks = await this.dependencies.listOverdueTasks(userId, this.now());
  return tasks.map(toDashboardTask);
}
```

### 5. `backend/src/features/dashboard/overdue-tasks/db/queries/list-overdue-tasks.query.ts`

```ts
// Exclude done, deleted, archived, and archived-project tasks; sort oldest deadline first.
return prisma.task.findMany({
  where: {
    userId,
    isDone: false,
    deletedAt: null,
    archivedAt: null,
    deadline: { not: null, lt: before },
  },
  orderBy: [{ deadline: 'asc' }, { createdAt: 'desc' }, { id: 'asc' }],
});
```

See [tests.md](tests.md) for deadline, timezone, count, and filtering coverage.
