# Home API Specification

**Version:** 1.0.0  
**Created:** 2026-09-24  
**Last Updated:** 2026-12-05

## Overview

Home and the Dashboard are frontend routes and do not expose a distinct `/api/home` or calendar API. Home task sections use `/api/tasks`; the `/dashboard` overview also loads the task list and builds its cards in the frontend. The sidebar calendar derives pending, completed, and overdue task markers from task data and navigates to the Tasks view with the selected date.

## APIs Used

| Method | Endpoint        | Home behavior                                     |
| ------ | --------------- | ------------------------------------------------- |
| `GET`  | `/api/projects` | Load projects for navigation and filtering.       |
| `GET`  | `/api/tasks`    | Load task list data for Home and dashboard cards. |
| `POST` | `/api/tasks`    | Create a task from the Home composer.             |

These endpoints require authentication. Their request and response contracts are maintained in the [Dashboard API specification](../dashboard/api-specification.md), [Project API specification](../projects/api-specification.md), and [Task API specification](../tasks/api-specification.md).
