# 01. Browse the Archive

**Version:** 1.0.0  
**Created:** 2026-09-24  
**Last Updated:** 2026-12-05

## In simple terms

The Archive page provides All, Tasks, and Projects tabs, with counts and cursor-based loading. All currently combines archived tasks and projects. The API also supports separately requesting archived labels, priorities, and statuses, though those types do not have tabs in the current page.

## Flowchart

```mermaid
flowchart TD
    A[Person opens Archive or selects a tab] --> B[GET /api/archive with type/limit/cursor]
    B --> C[Authenticate and validate query/cursor]
    C --> D[Load archived tasks and projects for owner]
    D --> E[Merge and sort newest first]
    E --> F[Return grouped rows, counts, next cursor]
    F --> G[Render list, counts, or Load more]
    G --> H{Restore all or Delete all?}
    H --> I[Confirm action]
    I --> J[Fetch all pages and apply per-item actions]
```

## Data flow walkthrough

Each numbered item describes one file. Comments explain the shared list and cursor paging.

### 1. `frontend/src/app/features/archive/components/archive-page/archive-page.ts`

```ts
// Read the selected item type from the URL and load that Archive tab.
protected load(tab: ArchiveTab): void {
  this.loading.set(true);
  this.items.set([]);
  this.request = this.archive.list(tab).subscribe({
    next: (page) => {
      this.items.set(page.items);
      this.nextCursor.set(page.nextCursor);
      this.mergeCounts(tab, page.counts);
      this.loading.set(false);
    },
  });
}
```

### 2. `frontend/src/app/features/archive/services/archive.service.ts`

```ts
list(tab: ArchiveTab, cursor?: string | null, limit = ARCHIVE_PAGE_SIZE): Observable<ArchivePage> {
  // Send the requested type, page size, and optional cursor.
  let params = new HttpParams().set('type', tab).set('limit', String(limit));
  if (cursor) params = params.set('cursor', cursor);
  return this.http.get<ApiArchiveResponse>(`${this.api}/archive`, { params }).pipe(map((body) => this.toPage(body)));
}
```

### 3. `backend/src/features/archive/archive.routes.ts`

```ts
router.get(
  '/',
  requireAuth(sessionService),
  validateRequest(archiveQueryValidator, 'query', 'Invalid archive query'),
  controller.list
);
```

### 4. `backend/src/features/archive/validators/archive-query.validator.ts`

```ts
// The API accepts each archived type; All defaults to tasks and projects.
export const archiveQueryValidator = z
  .object({
    type: z
      .enum(['all', 'tasks', 'projects', 'labels', 'priorities', 'statuses'])
      .default('all'),
    limit: z.coerce.number().int().min(1).max(50).default(20),
    cursor: cursorValue.optional(),
  })
  .strict();
```

### 5. `backend/src/features/archive/archive.service.ts`

```ts
// Query supported archive kinds and merge their rows into a newest-first page.
const archive = await service.list(userId, query);
return archive;
```

### 6. `backend/src/features/archive/archive.controller.ts`

```ts
// Use the authenticated owner and validated paging parameters for the archive response.
const archive = await service.list(
  req.auth!.userId,
  res.locals.validated as ArchiveQuery
);
res.status(200).json(archive);
```

The UI's All bulk actions walk all pages and call the owning resource's restore or delete endpoint for each task/project. The Archive API can return labels, priorities, and statuses when an explicit `type` is requested. See [tests.md](tests.md).
