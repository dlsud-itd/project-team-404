# Dashboard API Specification

**Version:** 1.0.0  
**Created:** 2026-09-24  
**Last Updated:** 2026-12-04

## Overview

Dashboard endpoints are rooted at `/api/dashboard`. Dashboard task summaries and streak data are scoped to the signed-in user and use the user's timezone where applicable. The current dashboard groups tasks into Today, Overdue, Ongoing, Upcoming, and Completed sections. The Streak page displays the daily streak: any task completed on a day counts, with vacation and days-off pauses applied.

## Endpoints

| Method | Endpoint                                | Purpose                                                                                |
| ------ | --------------------------------------- | -------------------------------------------------------------------------------------- |
| `GET`  | `/api/dashboard/current-upcoming-tasks` | List current and upcoming tasks in the requested date window.                          |
| `GET`  | `/api/dashboard/overdue-tasks`          | List incomplete tasks whose end date is before the user's local today.                 |
| `GET`  | `/api/dashboard/daily-streak`           | Return current/best daily streak, completion state, recent days, and timezone.         |
| `GET`  | `/api/dashboard/streaks`                | List recurring-task streak summaries; retained as an API, not shown in the current UI. |

The daily-streak response contains `currentStreak`, `longestStreak`, `doneToday`, `days` (the recent 28 local dates, oldest first, with `done` and `paused` flags), and `timezone`. A day counts when at least one task remains completed; a completion later undone does not count.

The sidebar calendar marks dates with tasks and overdue tasks. Selecting a date opens that day's tasks, or starts a new task with the selected date when none exist. The calendar does not add a separate API.

All endpoints require a bearer token. Query parameters are validated; invalid date windows, limits, or timezone values return `400`.

## Common Responses

| Status | Meaning                                               |
| ------ | ----------------------------------------------------- |
| `200`  | Dashboard data returned; empty collections are valid. |
| `400`  | Invalid query parameters.                             |
| `401`  | Missing or invalid authentication token.              |

For query and response contracts, see [Dashboard Views](../../sprints/sprint-4/api-specification.md) and [Streaks](../../sprints/sprint-6/api-specification.md).
