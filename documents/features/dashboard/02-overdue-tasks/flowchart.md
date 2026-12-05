# 02. Legacy Overdue Tasks API

**Version:** 1.0.0  
**Created:** 2026-09-24  
**Last Updated:** 2026-12-05

## Status

`GET /api/dashboard/overdue-tasks` remains available to API clients. The current `/dashboard` UI loads `/api/tasks` and builds its Overdue card in the frontend. See [Dashboard overview](../04-dashboard-overview/flowchart.md).

## API flow

```mermaid
flowchart TD
    A[API client requests overdue tasks] --> B[Authenticate and validate optional asOf]
    B --> C[Read owner's timezone and resolve local today]
    C --> D[Find open owned tasks due before today]
    D --> E[Include recurring occurrence dates when no end date exists]
    E --> F[Order oldest due or occurrence date first]
```

The optional `asOf` ISO timestamp supports clock-controlled requests; if omitted, the API uses the server clock. Local today is calculated in the owner's timezone. One-off tasks use their end date; recurring tasks without an end date use their occurrence date (start date). Completed, archived, deleted, and archived-project tasks are excluded. The response contract is in the [Dashboard API specification](../api-specification.md); see [tests.md](tests.md) for coverage.
