# Settings API Specification

**Version:** 1.0.0  
**Created:** 2026-09-24  
**Last Updated:** 2026-12-04

## Overview

Settings endpoints are rooted at `/api/settings`. Both operations require a bearer token and read or update only the caller's settings.

## Endpoints

| Method  | Endpoint        | Purpose                                                                                                                  |
| ------- | --------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `GET`   | `/api/settings` | Read settings, creating defaults when none exist.                                                                        |
| `PATCH` | `/api/settings` | Partially update appearance, project defaults/order, dashboard and task-view limits, Vacation Mode, and weekly days off. |

### Supported settings

- Today, Upcoming, and Overdue dashboard task limits: integers of at least 1, bounded by the database integer maximum (2,147,483,647).
- Dashboard project limit: integer from 1 to 50.
- List, Table, Board, and Timeline task-view limits: integers of at least 1, bounded by the database integer maximum (2,147,483,647).
- Font size/family and theme preset: validated preference values; themes are selected from presets.
- `defaultProjectId` and `dashboardProjectSort`: control the destination for new tasks and dashboard project ordering.
- `vacationMode`: boolean; `daysOff`: unique ISO weekday numbers from 1 (Monday) through 7 (Sunday).
- `dashboardTaskLimit` is a legacy setting retained for older clients; the current dashboard uses the three per-section task limits.

Custom task statuses are managed separately by the [Statuses API](../statuses/api-specification.md). Priority and label configuration also have their own APIs.

## Common Responses

| Status | Meaning                                            |
| ------ | -------------------------------------------------- |
| `200`  | Settings returned or updated.                      |
| `400`  | Invalid setting value or unsupported update field. |
| `401`  | Missing or invalid authentication token.           |

Settings defaults are created for each account and partial updates preserve fields that are not included. Field-level background and original settings contracts are documented in [Settings & Dashboard Limits](../../sprints/sprint-5/api-specification.md).
