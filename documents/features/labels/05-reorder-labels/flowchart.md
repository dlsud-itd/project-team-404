# 05. Reorder Labels

**Version:** 1.0.0  
**Created:** 2026-09-24  
**Last Updated:** 2026-12-04

## In simple terms

The Labels settings page lets a person drag labels or use move controls to change their order. The page immediately shows the new order, sends every active label ID to the API, and rolls back with a toast if saving fails.

## Flowchart

```mermaid
flowchart TD
    A[Person moves a label] --> B[Update list order locally]
    B --> C[PUT /api/labels/reorder]
    C --> D[Validate the complete active label order]
    E --> F{Saved?}
    F -- Yes --> G[Keep the persisted order across Settings, pickers, and filters]
    F -- No --> H[Restore the previous order and show an error]
```

## Data flow walkthrough

Each numbered item describes one file. The backend validates and persists the caller's active label order.

### 1. `frontend/src/app/features/settings/labels/label-settings.ts`

```ts
private reorder(from: number, to: number): boolean {
  const previous = this.labels();
  const next = moveItem(previous, from, to);
  if (!next) return false;
  // Show the requested order immediately and ask the service to persist it.
  this.labels.set(next.map((label, index) => ({ ...label, sortOrder: index })));
  this.api.reorder(next.map((label) => label.id)).subscribe({
    // Restore the old order and report failure if the request errors.
    error: () => {
      this.labels.set(previous);
      this.toast.error(LABEL_REORDER_FAILED_MESSAGE);
    },
  });
  return true;
}
```

### 2. `frontend/src/app/features/settings/services/labels.service.ts`

```ts
reorder(labelIds: readonly number[]): Observable<number[]> {
  // Save the ordered active-label IDs through the organization endpoint.
  return this.http.put<{ labelIds: number[] }>(`${this.baseUrl}/reorder`, { labelIds })
    .pipe(map((body) => body.labelIds));
}
```

The Labels organization router handles this authenticated reorder request and persists `sort_order`. See [tests.md](tests.md) for ordering and error-handling coverage.
