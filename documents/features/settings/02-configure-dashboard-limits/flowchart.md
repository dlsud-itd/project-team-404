# 02. Retained Dashboard and Task-View Limit Settings

**Version:** 1.0.0  
**Created:** 2026-09-24  
**Last Updated:** 2026-12-05

## Status

The former Config page is no longer available. `/settings/config` redirects to `/settings/profile`; the current Settings UI provides Profile and Preferences, with theme and font controls. The backend still accepts and returns dashboard/task-view limits and productivity preference fields for existing clients and stored settings.

## Retained API flow

```mermaid
flowchart TD
    A[Client requests GET /api/settings] --> B[Return saved settings or create defaults]
    C[Client PATCHes supported settings fields] --> D[Authenticate and validate body]
    D --> E[Update only submitted fields]
    E --> F[Return updated settings]
```

Task limits must be positive integers within the database integer range; the dashboard project limit remains 1–50. The current dashboard itself uses fixed card previews and does not read the legacy dashboard widget limits. Existing task-view limit values continue to inform list/view pagination.

See the [Settings API specification](../api-specification.md) for all retained fields and current UI scope.
