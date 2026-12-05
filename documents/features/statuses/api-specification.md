# Task Statuses API Specification

**Version:** 1.0.0
**Created:** 2026-12-03
**Last Updated:** 2026-12-05

## Overview

Status endpoints are rooted at `/api/statuses`. Every endpoint requires a bearer token and operates only on the authenticated user's statuses. Statuses are assigned to a category: `todo`, `in_progress`, or `complete`. Each category has an active default status.

## Endpoints

| Method   | Endpoint                          | Purpose                                                                 |
| -------- | --------------------------------- | ----------------------------------------------------------------------- |
| `GET`    | `/api/statuses`                   | List active statuses; pass `isArchived=true` to list archived statuses. |
| `POST`   | `/api/statuses`                   | Create a status with a name, category, and optional color.              |
| `PUT`    | `/api/statuses/reorder`           | Save the order of all active status IDs.                                |
| `PUT`    | `/api/statuses/:statusId`         | Update a status name or color.                                          |
| `PUT`    | `/api/statuses/:statusId/default` | Set the status as the default for its category.                         |
| `PUT`    | `/api/statuses/:statusId/archive` | Archive or restore a status using `isArchived`.                         |
| `DELETE` | `/api/statuses/:statusId`         | Permanently delete an archived, non-default status.                     |

## Behavior and responses

- Status names are unique per user. Colors, when supplied, must be six-digit hex values.
- A new status becomes its category's default only when that category has no active default.
- A default status cannot be archived or deleted. Archiving another status moves its tasks to the active default in the same category. Before permanently deleting an archived status, its tasks are reassigned to that active default.
- Reordering must include every active status exactly once; a stale/incomplete order returns `409`.
- Archived statuses can be listed with `GET /api/archive?type=statuses` (the current Archive UI does not expose a statuses tab).
- Successful reads and updates return `200`; creation returns `201`; successful reordering or deletion returns `204`.
- Invalid input returns `400`, missing or non-owned statuses return `404`, and conflicting state/name changes return `409`.

The Board groups configured statuses by category. Its completion categories remain distinct from the user-defined status names and order.
