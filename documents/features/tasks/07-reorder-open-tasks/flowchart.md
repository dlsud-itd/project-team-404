# 07. Reorder Open Tasks

**Version:** 1.0.0  
**Created:** 2026-09-24  
**Last Updated:** 2026-12-05

## In simple terms

In List view, a person can drag open tasks to choose their order. A project-scoped list saves order within that project. The unfiltered all-Tasks list saves one independent manual order across all projects. Reordering is disabled for completed tasks, non-List views, custom sorts, active filters, or lists too large for the loaded task set.

## Flowchart

```mermaid
flowchart TD
    A[Person drags an open task in List view] --> B{All Tasks or one project?}
    B -- One project --> C[Build complete open-task order for that project]
    B -- All Tasks --> D[Build global manual order across projects]
    C --> E[PUT /api/tasks/reorder]
    D --> E
    E --> F[Validate unique task IDs and complete scope]
    F --> G[Persist project position or global manual_position]
    G --> H{Saved?}
    H -- Yes --> I[Keep the new order]
    H -- No --> J[Restore prior order and show an error]
```

## Data flow walkthrough

The Home Tasks page renders drag handles in the eligible List view and saves a full order. Filters and custom sorting disable reordering so the displayed subset cannot produce an incomplete order.

### Request payloads

Project-scoped order:

```json
{ "projectId": 12, "taskIds": [4, 7, 9] }
```

All-Tasks manual order:

```json
{ "projectId": null, "taskIds": [4, 7, 9], "scope": "all" }
```

The API rejects duplicate, foreign, inactive, or incomplete task sets. See the [Tasks API specification](../api-specification.md) and [tests.md](tests.md).
