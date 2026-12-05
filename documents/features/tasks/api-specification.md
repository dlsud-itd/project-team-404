# Tasks API Specification

**Version:** 1.0.0  
**Created:** 2026-09-24  
**Last Updated:** 2026-12-05

## Overview

Task endpoints are rooted at `/api/tasks`. All task operations require a bearer token and are scoped to the authenticated user. `scheduledDate` is the optional start date and `dueDate` is the optional end date for a one-off task; recurring tasks require a start date. The former `deadline` field has been removed. Invalid input returns `400`; missing or non-owned tasks return `404`.

## Task CRUD and Organization

| Method   | Endpoint                             | Purpose                                                                                              |
| -------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| `POST`   | `/api/tasks`                         | Create a task.                                                                                       |
| `GET`    | `/api/tasks`                         | List tasks with status, priority, label, date, recurrence, archive, sorting, and pagination filters. |
| `GET`    | `/api/tasks/:taskId`                 | Read a task.                                                                                         |
| `PUT`    | `/api/tasks/:taskId`                 | Update task fields and completion state.                                                             |
| `DELETE` | `/api/tasks/:taskId`                 | Delete a task.                                                                                       |
| `PUT`    | `/api/tasks/reorder`                 | Save the open-task order within one project or across all of the user's tasks.                       |
| `PUT`    | `/api/tasks/:taskId/archive`         | Archive or restore a task.                                                                           |
| `PUT`    | `/api/tasks/:taskId/priority`        | Assign a priority to a task.                                                                         |
| `GET`    | `/api/tasks/:taskId/labels`          | List labels attached to a task.                                                                      |
| `POST`   | `/api/tasks/:taskId/labels`          | Attach labels to a task.                                                                             |
| `DELETE` | `/api/tasks/:taskId/labels/:labelId` | Detach a label from a task.                                                                          |
| `PUT`    | `/api/tasks/:taskId/reschedule`      | Reschedule a task to a date or postpone a recurring occurrence.                                      |
| `GET`    | `/api/tasks/:taskId/postpone-date`   | Preview the next date available to a recurring task.                                                 |

## Scheduling and Views

| Method | Endpoint                        | Purpose                                                                            |
| ------ | ------------------------------- | ---------------------------------------------------------------------------------- |
| `PUT`  | `/api/tasks/:taskId/schedule`   | Set or clear the start date.                                                       |
| `PUT`  | `/api/tasks/:taskId/due-date`   | Set or clear the end date.                                                         |
| `PUT`  | `/api/tasks/:taskId/recurrence` | Set recurrence frequency, interval, selected weekdays or month days, and end date. |
| `GET`  | `/api/tasks/board`              | List tasks grouped by configured status/category.                                  |
| `PUT`  | `/api/tasks/board/reorder`      | Move a task between board categories and positions.                                |
| `GET`  | `/api/tasks/timeline`           | List tasks in a requested date range with supported filters.                       |
| `GET`  | `/api/tasks/:taskId/streak`     | Read a recurring task's completion streak (API; no per-task UI).                   |

### Task list filters and views

The list query supports `projectId`, `status` (`all`, `active`, or `completed`), `statusIds`, priority names/IDs, label IDs, `dueFrom`, `dueTo`, `hasDueDate`, `overdue`, `recurring`, `isArchived`, and supported sort/pagination fields. The Tasks filter dialog presents project, priority, label, separate Start date and End date controls for the date window, repeat, status, and completion filters. A custom start date requires an end date on or after it; an end date can be set alone. An end-date filter can also match recurring tasks using their scheduled occurrence date; a start-date-only filter matches the task's end date. The selected project and other supported filters are kept in URL state. Status filters refer to configured statuses; board completion categories remain separate.

The view switcher provides List, Table, Board, and Timeline modes. In List view, open tasks can be reordered within a project or, in the unfiltered all-Tasks list, across projects. On the all-Tasks and Inbox Lists, a collapsible Completed section shows completed tasks newest first and supports archiving one or all; it is separate from the Completed Home section, which shows completion history for the selected scope. Custom sorting, filters, completed tasks, and non-List views disable manual reordering. Project order uses the project position; the all-Tasks order is stored separately in `manualPosition`.

The Table view's Columns menu lets users show or hide optional columns and remembers the selection in the browser. The Board view can group tasks by status, priority, project, or label, and can be scoped to one project.

The Timeline offers Week and Month zoom. In Month view, scrolling past a month edge offers navigation to the adjacent month; scrolling again or choosing the arrow moves there. Hovering over a task bar shows a details card; click to edit, use its checkbox to complete, or open its task-action menu.

Shared task actions are available from task views; hold a task for 500 ms to start it, or use the task menu for status, priority, labels, project, date, and archive actions. The menu opens as a popover on desktop and a bottom sheet on narrow or touch displays.

`PUT /api/tasks/:taskId/reschedule` accepts either `{ "date": "YYYY-MM-DD" }` or `{ "postpone": true }` for a recurring task. `GET /api/tasks/:taskId/postpone-date` previews the computed postpone date. The menu also offers Today, Tomorrow, and Next week; Custom date is available for one-off tasks. A recurring task's displayed due date is its occurrence date.

`PUT /api/tasks/reorder` accepts `{ "projectId": 12, "taskIds": [4, 7] }` for a project, or `{ "projectId": null, "taskIds": [4, 7], "scope": "all" }` for the user's complete active-task order. Task IDs must be unique and identify every eligible open task in the selected scope; stale or incomplete orders conflict. The all-Tasks manual order is persisted in `manual_position`.

Monthly recurrence accepts multiple day-of-month choices from 1–31 plus 32 to represent the month's last day. The interval chooses every month, every other month, or a custom number of months.

Per-task streak details remain available through `/api/tasks/:taskId/streak`, but the current interface no longer shows per-task streak badges or details. Habit points and the HP Pet are documented in the [Dashboard specification](../dashboard/api-specification.md).

## Common Responses

| Status | Meaning                                                                                                                               |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| `200`  | Read, update, task deletion, organization, or view operation completed.                                                               |
| `201`  | Task created.                                                                                                                         |
| `400`  | Invalid path, query, or request body.                                                                                                 |
| `401`  | Missing or invalid authentication token.                                                                                              |
| `404`  | Task is missing or not owned by the caller.                                                                                           |
| `409`  | A valid reorder or state change conflicts with current task state, including a recurring series with no later occurrence to postpone. |

Detailed field, query, and response contracts are in the [Task API specification](../../sprints/sprint-3/api-specification.md), [Task organization API specification](../../sprints/sprint-5/api-specification.md), and [Task views and streaks specification](../../sprints/sprint-6/api-specification.md).
