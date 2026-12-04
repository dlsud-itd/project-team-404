# 02. Legacy Overdue Tasks API

**Version:** 1.0.0  
**Created:** 2026-09-24  
**Last Updated:** 2026-12-05

## Status

`GET /api/dashboard/overdue-tasks` remains available for API clients. The current `/dashboard` UI loads `/api/tasks` and builds its Overdue card in the frontend. See [Dashboard overview](../04-dashboard-overview/flowchart.md).

## API flow

```mermaid
flowchart TD
    A[API client requests overdue tasks] --> B[Authenticate and validate query]
    B --> C[Read owner's timezone]
    C --> D[Find open owned tasks with due date before local today]
    D --> E[Order by due date and return tasks]
```

The route uses the owner's local date to identify overdue tasks. Its request and response contract is retained in the [Dashboard API specification](../api-specification.md).
