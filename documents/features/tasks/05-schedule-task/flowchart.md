# 05. Schedule and Repeat a Task

**Version:** 1.0.0  
**Created:** 2026-09-24  
**Last Updated:** 2026-12-05

## In simple terms

The task form lets a person set optional start (`scheduledDate`) and end (`dueDate`) dates for one-off tasks. Repeating tasks require a start date. The separate deadline field has been removed. Recurrence supports daily, weekly, and monthly rules with an interval, selected weekdays or multiple month days (including the last day), and an optional end date. Empty date fields clear the saved value.

## Flowchart

```mermaid
flowchart TD
    A[Person edits task schedule] --> B[Validate dates and recurrence rules]
    B --> C[Save changed schedule fields]
    C --> D[PUT schedule, due-date, and recurrence endpoints]
    D --> E[Verify task is owned and active]
    E --> F[Persist date/repeat rule]
    F --> G[Update task store and show saved state]
    B -- Invalid --> H[Show field error; do not save]
```

## Data flow walkthrough

Each numbered item describes one file. Comments explain form normalization and the scheduling API.

### 1. `frontend/src/app/features/tasks/task-crud/task-form/task-form.ts`

```ts
// Normalize date inputs before they are sent to the API.
return {
  scheduledDate: scheduledDate || null,
  dueDate: dueDate || null,
  recurrence,
  recurrenceInterval,
  // Selected days and end date are sent when the repeat rule uses them.
  recurrenceDays,
  recurrenceEndDate:
    recurrence !== 'none' && recurrenceEnds === 'date'
      ? recurrenceEndDate || null
      : null,
};
```

### 2. `frontend/src/app/features/tasks/task-crud/services/task.service.ts`

```ts
save(taskId: number, { details, schedule }: TaskChanges): Observable<void> {
  const requests: Observable<unknown>[] = [];
  if (Object.keys(details).length) requests.push(this.update(taskId, details));
  // Delegate schedule fields to the scheduling service after detail changes.
  if (Object.keys(schedule).length) requests.push(this.scheduling.save(taskId, schedule));
  if (!requests.length) return of(undefined);
  return concat(...requests).pipe(last(), map(() => undefined));
}
```

### 3. `frontend/src/app/features/tasks/task-scheduling/services/task-scheduling.service.ts`

```ts
// Save changed schedule fields in sequence; a failed request stops later saves.
const {
  scheduledDate,
  dueDate,
  recurrence,
  recurrenceInterval,
  recurrenceDays,
  recurrenceEndDate,
} = changes;
if (scheduledDate !== undefined)
  requests.push(this.setScheduledDate(taskId, scheduledDate));
if (dueDate !== undefined) requests.push(this.setDueDate(taskId, dueDate));
if (recurrence !== undefined) {
  requests.push(
    this.setRecurrence(taskId, recurrence, {
      ...(recurrenceInterval === undefined ? {} : { recurrenceInterval }),
      ...(recurrenceDays === undefined ? {} : { recurrenceDays }),
      ...(recurrenceEndDate === undefined ? {} : { recurrenceEndDate }),
    })
  );
}
```

### 4. `backend/src/features/tasks/task-scheduling/task-scheduling.routes.ts`

```ts
router.put(
  '/:taskId/due-date',
  requireAuth(sessionService),
  validateTaskId,
  requireOwnedTask,
  validateRequest(taskDueDateValidator, 'body', 'Invalid due date'),
  controller.setDueDate
);
router.put(
  '/:taskId/recurrence',
  requireAuth(sessionService),
  validateTaskId,
  requireOwnedTask,
  validateRequest(recurrenceRuleValidator, 'body', 'Invalid recurrence rule'),
  controller.setRecurrence
);
```

### 5. `backend/src/features/tasks/task-scheduling/task-scheduling.service.ts`

The service updates only the authenticated user's active task. Recurrence settings are persisted with their interval, selected days, and optional end date; completing a recurring task records the occurrence and creates the next occurrence when one remains.

### 6. `backend/src/features/tasks/task-scheduling/db/queries/update-task-schedule.query.ts`

```ts
// Update only a live, non-archived task and convert empty dates to database nulls.
const result = await prisma.task.updateMany({
  where: { id: taskId, userId, deletedAt: null, archivedAt: null },
  data: {
    ...(input.dueDate !== undefined
      ? {
          dueDate: input.dueDate
            ? new Date(`${input.dueDate}T00:00:00.000Z`)
            : null,
        }
      : {}),
    // Convert recurring rule fields through the shared recurrence-data mapper.
    ...toRecurrenceData(input),
  },
});
```

See [tests.md](tests.md) for start/end date, recurrence interval, and time-zone coverage.
