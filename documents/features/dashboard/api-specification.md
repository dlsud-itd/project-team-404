# Dashboard API Specification

**Version:** 1.0.0  
**Created:** 2026-09-24  
**Last Updated:** 2026-12-05

## Overview

Dashboard endpoints are rooted at `/api/dashboard`. The `/dashboard` page loads the user's task list from `/api/tasks` and presents Today, Overdue, Ongoing, Upcoming, and Completed cards. The separate `/streak` Habit points page reads daily streak and points data. The older current/upcoming and overdue endpoints remain available to API clients but are no longer used by dashboard widgets.

## Endpoints

| Method | Endpoint                                | Purpose                                                                                                   |
| ------ | --------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `GET`  | `/api/dashboard/current-upcoming-tasks` | Legacy API: list open tasks due within the requested date window.                                         |
| `GET`  | `/api/dashboard/overdue-tasks`          | Legacy API: list incomplete tasks overdue in the owner's timezone; accepts optional `asOf` ISO timestamp. |
| `GET`  | `/api/dashboard/daily-streak`           | Return daily streak, Habit points, recent days, and timezone.                                             |
| `GET`  | `/api/dashboard/streaks`                | List recurring-task streak summaries; retained as an API, not shown in the current UI.                    |

The daily-streak response contains `currentStreak`, `longestStreak`, `doneToday`, `pointsToday`, `totalPoints`, `dailyQuota` (5), `days`, and `timezone`. Each of the recent 28 local dates includes `done`, `points`, and `paused`. A task earns one point on its first completion date if it is still completed; points per day are capped at five. Days with points count toward the streak; days off and vacation dates are paused.

The dashboard derives its cards from the task list: Today, Overdue, Ongoing, Upcoming (the next 14 days), and Completed (the last 7 days). Each card previews up to three tasks and links to the corresponding Tasks section for the rest. In the sidebar calendar, task dates show pending, completed, or overdue markers; selecting a date opens that day's tasks, or starts a new task with the selected date when none exist. The calendar does not add a separate API.

The retained `/api/dashboard/overdue-tasks` endpoint accepts optional `asOf` as a validated ISO timestamp and otherwise uses the server clock. It determines local today from the owner's timezone and includes overdue recurring occurrence dates when no end date exists. The current Dashboard does not use this endpoint for its Overdue card.

The Habit points page also shows the HP Pet. The pet is ready to adopt at 10 lifetime HP, grows to Teen at 25 HP and Adult at 50 HP. Its chosen name is stored in browser local storage per account; after adoption, the floating pet is available across signed-in pages.

All endpoints require a bearer token. Query parameters are validated; invalid date windows, limits, or timezone values return `400`.

## Common Responses

| Status | Meaning                                               |
| ------ | ----------------------------------------------------- |
| `200`  | Dashboard data returned; empty collections are valid. |
| `400`  | Invalid query parameters.                             |
| `401`  | Missing or invalid authentication token.              |

For query and response contracts, see [Dashboard Views](../../sprints/sprint-4/api-specification.md) and [Streaks](../../sprints/sprint-6/api-specification.md).
