# 09. Switch Between Task Views

**Version:** 1.0.0  
**Created:** 2026-09-24  
**Last Updated:** 2026-12-04

## In simple terms

The person switches between List, Table, Board, and Timeline views. The selected view and supported filters are kept in URL state. Board columns use the user's configured statuses, grouped by the To Do, In Progress, and Complete categories, rather than a fixed three-column layout.

## Flowchart

```mermaid
flowchart TD
    A[Person selects List, Table, Board, or Timeline] --> B[Update view query parameter]
    B --> C[Task view observes URL]
    C --> D{Selected view}
    D -- List or Table --> E[GET /api/tasks]
    D -- Board --> F[GET /api/tasks/board and load configured statuses]
    D -- Timeline --> I[GET /api/tasks/timeline for the selected date range]
    E --> G[Render selected task view]
    F --> H[Render configured status columns by category]
    I --> J[Render filtered timeline bars]
```

## Data flow walkthrough

The selected view is stored in the URL, preserving the active project and task filters across view changes and browser navigation. List and Table use `/api/tasks`, Board uses `/api/tasks/board`, and Timeline uses `/api/tasks/timeline`. All four views share the task quick-actions menu and completion controls. See [tests.md](tests.md) for view and board coverage.
