# 02. Create a Task from Home

**Version:** 1.0.0  
**Created:** 2026-09-24  
**Last Updated:** 2026-12-04

## In simple terms

From Home, the person can create a task inline from All Tasks or use the sidebar calendar's add-task action. The calendar also navigates task views to the selected date. Task creation uses the shared task API and task model, which has start/end dates and no separate deadline field.

## Flowchart

```mermaid
flowchart TD
    A[Person chooses Add task on Home or calendar] --> B[Open task composer]
    B --> C[Enter title, project, priority, and date fields]
    C --> D[POST /api/tasks]
    D --> E[Validate and create for signed-in user]
    E --> F[Add task to dashboard store]
    F --> G[Close composer and stay on Home]
```

## Data flow walkthrough

Each numbered item describes one file. Comments explain the Home-specific quick-create path.

### 1. `frontend/src/app/features/home/home.html`

```html
<!-- The calendar's Add task event opens the task composer. -->
<app-mini-calendar (addTask)="composing.set(true)" />
<!-- The dashboard owns the inline composer state. -->
<app-all-tasks [(composing)]="composing" />
```

### 2. `frontend/src/app/features/home/board/all-tasks.ts`

```ts
protected create(): void {
  if (this.form.invalid) return;
  const { title, projectId, priorityId, due } = this.form.getRawValue();
  // Send an open, non-recurring task with the Home form's end date and chosen/default priority.
  this.tasksApi.create({
    ...(projectId ? { projectId: Number(projectId) } : {}),
    priorityId,
    title: title.trim(),
    description: null,
    dueDate: due || null,
    recurrence: 'none',
    recurrenceDays: [],
    recurrenceEndDate: null,
  }).subscribe({
    next: (task) => {
      this.store.upsertTask(task);
      this.composing.set(false);
    },
  });
}
```

### 3. `frontend/src/app/features/tasks/task-crud/services/task.service.ts`

```ts
// Use the shared task creation endpoint and map the returned API task into app state.
create(request: CreateTaskRequest): Observable<Task> {
  return this.http.post<ApiTask>(this.baseUrl, toCreateTaskBody(request, this.legacyPriority))
    .pipe(map(toTask), tap((task) => this.store.upsert(task)));
}
```

### 4. `backend/src/features/tasks/task-crud/task-crud.service.ts`

```ts
// Resolve the requested project or this user's Inbox, then create the owned task.
async create(userId: string, input: CreateTaskInput) {
  const projectId = await this.resolveProjectId(userId, input.projectId);
  return toTaskModel(await this.dependencies.createTask(userId, { ...input, projectId }));
}
```

See [tests.md](tests.md) for Home composer and task creation coverage.
