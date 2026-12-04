# 02. Configure Dashboard Limits

**Version:** 1.0.0  
**Created:** 2026-09-24  
**Last Updated:** 2026-12-04

## In simple terms

The person configures separate Today, Upcoming, and Overdue dashboard task limits, a dashboard project limit, and List, Table, Board, and Timeline task-view limits. Task limits must be at least 1 and are bounded only by the database integer maximum; the dashboard project limit is 1–50. The same Config page also supports Vacation Mode and weekly days off.

## Flowchart

```mermaid
flowchart TD
    A[Person opens Config] --> B[Load saved settings]
    B --> C[Change dashboard section, project, or task-view limit]
    C --> D{Value in the field's allowed range?}
    D -- No --> E[Show validation; disable Save]
    D -- Yes --> F[PATCH /api/settings]
    B --> G[Change Vacation Mode or days off]
    G --> F
    B --> H[Choose Reset to defaults]
    H --> F
    F --> I[Persist settings and refresh shared store]
```

## Data flow walkthrough

Each numbered item describes one file. Comments explain validation, persistence, and which views consume the values.

### 1. `frontend/src/app/features/settings/config/config-settings.ts`

```ts
protected save(): void {
  this.form.markAllAsTouched();
  if (!this.canSave()) return;
  // Save changed dashboard/view limits and productivity preferences.
  this.persist(this.form.getRawValue());
}

protected resetToDefaults(): void {
  // Reset is a saved change, not just a local form reset.
  this.persist(DEFAULT_SETTINGS, 'Limits reset to the defaults.');
}
```

### 2. `frontend/src/app/features/settings/state/settings.store.ts`

```ts
readonly todayLimit = computed(() => this.current().todayTaskLimit);
readonly upcomingLimit = computed(() => this.current().upcomingTaskLimit);
readonly overdueLimit = computed(() => this.current().overdueTaskLimit);
readonly projectLimit = computed(() => this.current().dashboardProjectLimit);
readonly listLimit = computed(() => this.current().listTaskLimit);
readonly tableLimit = computed(() => this.current().tableTaskLimit);
readonly boardLimit = computed(() => this.current().boardTaskLimit);
readonly timelineLimit = computed(() => this.current().timelineTaskLimit);

save(changes: SettingsChanges): Observable<UserSettings> {
  // Persist through SettingsService and update cached shared settings on success.
  return this.injector.get(SettingsService).update(changes).pipe(tap((settings) => this.set(settings)));
}
```

### 3. `backend/src/features/settings/settings.routes.ts`

```ts
router.patch(
  '/',
  auth,
  // Reject unsupported fields and out-of-range values before persistence.
  validateRequest(updateSettingsValidator, 'body', 'Invalid settings update'),
  controller.update
);
```

### 4. `backend/src/features/settings/validators/update-settings.validator.ts`

```ts
const taskLimit = z.coerce.number().int().min(1).max(2_147_483_647).optional();

// The only upper bound is the database integer maximum.
todayTaskLimit: taskLimit,
upcomingTaskLimit: taskLimit,
overdueTaskLimit: taskLimit,
dashboardProjectLimit: z.coerce.number().int().min(1).max(50).optional(),
listTaskLimit: taskLimit,
tableTaskLimit: taskLimit,
boardTaskLimit: taskLimit,
timelineTaskLimit: taskLimit,
vacationMode: z.boolean().optional(),
daysOff: z.array(z.number().int().min(1).max(7)).optional(),
```

### 5. `backend/src/features/settings/db/queries/update-settings.query.ts`

```ts
return prisma.userSetting.upsert({
  where: { userId },
  // Create defaults on first update; otherwise update only the submitted limit fields.
  create: {
    userId,
    dashboardTaskLimit: input.dashboardTaskLimit ?? 5,
    dashboardProjectLimit: input.dashboardProjectLimit ?? 5,
    todayTaskLimit: input.todayTaskLimit ?? 20,
    upcomingTaskLimit: input.upcomingTaskLimit ?? 20,
    overdueTaskLimit: input.overdueTaskLimit ?? 20,
    listTaskLimit: input.listTaskLimit ?? 50,
    tableTaskLimit: input.tableTaskLimit ?? 50,
    boardTaskLimit: input.boardTaskLimit ?? 20,
    timelineTaskLimit: input.timelineTaskLimit ?? 10,
  },
  update: {
    ...(input.dashboardTaskLimit !== undefined
      ? { dashboardTaskLimit: input.dashboardTaskLimit }
      : {}),
    ...(input.dashboardProjectLimit !== undefined
      ? { dashboardProjectLimit: input.dashboardProjectLimit }
      : {}),
    ...(input.todayTaskLimit !== undefined
      ? { todayTaskLimit: input.todayTaskLimit }
      : {}),
    ...(input.upcomingTaskLimit !== undefined
      ? { upcomingTaskLimit: input.upcomingTaskLimit }
      : {}),
    ...(input.overdueTaskLimit !== undefined
      ? { overdueTaskLimit: input.overdueTaskLimit }
      : {}),
    ...(input.listTaskLimit !== undefined
      ? { listTaskLimit: input.listTaskLimit }
      : {}),
    ...(input.tableTaskLimit !== undefined
      ? { tableTaskLimit: input.tableTaskLimit }
      : {}),
    ...(input.boardTaskLimit !== undefined
      ? { boardTaskLimit: input.boardTaskLimit }
      : {}),
    ...(input.timelineTaskLimit !== undefined
      ? { timelineTaskLimit: input.timelineTaskLimit }
      : {}),
  },
});
```

The dashboard widgets, project sidebar, and task views read their respective values from the shared SettingsStore. See [tests.md](tests.md).
