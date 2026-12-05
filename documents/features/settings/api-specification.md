# Settings API Specification

**Version:** 1.0.0  
**Created:** 2026-09-24  
**Last Updated:** 2026-12-05

## Overview

Settings endpoints are rooted at `/api/settings`. Both operations require a bearer token and read or update only the caller's settings.

## Endpoints

| Method  | Endpoint        | Purpose                                                                 |
| ------- | --------------- | ----------------------------------------------------------------------- |
| `GET`   | `/api/settings` | Read settings, creating defaults when none exist.                       |
| `PATCH` | `/api/settings` | Partially update appearance and retained project/productivity settings. |

### Supported settings

- Today, Upcoming, and Overdue dashboard task limits: integers of at least 1, bounded by the database integer maximum (2,147,483,647).
- Dashboard project limit: integer from 1 to 50.
- List, Table, Board, and Timeline task-view limits: integers of at least 1, bounded by the database integer maximum (2,147,483,647).
- Font size/family and theme preset: validated preference values; themes are selected from presets.
- `defaultProjectId` and `dashboardProjectSort`: control the destination for new tasks and dashboard project ordering.
- `vacationMode`: boolean; `daysOff`: unique ISO weekday numbers from 1 (Monday) through 7 (Sunday).
- `dashboardTaskLimit` is a legacy setting retained for older clients; the current dashboard uses the three per-section task limits.

The current Settings UI exposes theme and font preferences on `/settings/preferences`; `/settings/config` redirects to the Profile page. Dashboard/task-view limits and productivity fields remain accepted by the API and persisted for compatibility, but no current Settings screen edits them. Project defaults/order are managed from project/navigation controls. Custom statuses, priorities, and labels have their own APIs and screens.

## Common Responses

| Status | Meaning                                            |
| ------ | -------------------------------------------------- |
| `200`  | Settings returned or updated.                      |
| `400`  | Invalid setting value or unsupported update field. |
| `401`  | Missing or invalid authentication token.           |

Settings defaults are created for each account and partial updates preserve fields that are not included. Field-level background and original settings contracts are documented in [Settings & Dashboard Limits](../../sprints/sprint-5/api-specification.md).
