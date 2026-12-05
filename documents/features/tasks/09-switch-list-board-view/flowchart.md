# 09. Switch Between Task Views

**Version:** 1.0.0  
**Created:** 2026-09-24  
**Last Updated:** 2026-12-05

## In simple terms

The person switches between List, Table, Board, and Timeline views. The selected view and supported filters are kept in URL state. Board tasks can be grouped by status, priority, project, or label; the Board toolbar also selects a project. Table columns can be shown or hidden from the Columns menu, with the selection remembered in the browser.

## Flowchart

```mermaid
flowchart TD
    A[Person selects List, Table, Board, or Timeline] --> B[Update view query parameter]
    B --> C[Task view observes URL]
    C --> D{Selected view}
    D -- List or Table --> E[GET /api/tasks]
    D -- Board --> F[GET /api/tasks/board and load configured statuses]
    D -- Timeline --> I[GET /api/tasks/timeline for the selected date range]
    E --> G{Selected list view}
    G -- List --> M[Render List]
    G -- Table --> L[Render selected columns]
    F --> H[Regroup returned tasks by chosen Board field]
    H --> K[Render grouped Board columns]
    I --> J[Render filtered timeline bars]
```

## Data flow walkthrough

The selected view is stored in the URL, preserving the active project and task filters across view changes and browser navigation. List and Table use `/api/tasks`, Board uses `/api/tasks/board`, and Timeline uses `/api/tasks/timeline`. Table column visibility is stored in the browser; Board grouping is a view control, with Project grouping available only when showing all projects. All four views share the task quick-actions menu and completion controls. See [tests.md](tests.md) for view and board coverage.
