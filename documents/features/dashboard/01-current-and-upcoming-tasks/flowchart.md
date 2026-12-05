# 01. Legacy Current and Upcoming Tasks API

**Version:** 1.0.0  
**Created:** 2026-09-24  
**Last Updated:** 2026-12-05

## Status

`GET /api/dashboard/current-upcoming-tasks` remains available for API clients. The current `/dashboard` UI no longer uses this endpoint; it loads `/api/tasks` and builds Today and Upcoming cards in the frontend. See [Dashboard overview](../04-dashboard-overview/flowchart.md).

## API flow

```mermaid
flowchart TD
    A[API client requests current/upcoming tasks] --> B[Validate date-window query]
    B --> C[Read owner's timezone]
    C --> D[Load open owned tasks in requested due-date window]
    D --> E[Return mapped task list]
```

The route is authenticated and uses the user's timezone to determine date boundaries. Its request and response contract is retained in the [Dashboard API specification](../api-specification.md).
