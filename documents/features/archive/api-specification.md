# Archive API Specification

**Version:** 1.0.0  
**Created:** 2026-09-24  
**Last Updated:** 2026-12-05

## Overview

The Archive API lists archived tasks, projects, labels, priorities, and statuses for the authenticated user. Archiving, restoring, and permanently deleting an item use the owning resource's API rather than a separate Archive write endpoint.

The API accepts `type=all|tasks|projects|labels|priorities|statuses`, with cursor pagination and a limit of 1–50 (default 20). `type=all` currently returns tasks and projects; request the other types explicitly. The current Archive UI exposes All, Tasks, and Projects tabs and bulk restore/delete actions for the All listing. Label, priority, and status archive states remain available through their resource APIs.

All paths below are rooted at `/api`. Except for public authentication endpoints, requests require the caller's bearer token. Resource access is scoped to the authenticated user.

## Endpoints

| Method   | Endpoint                              | Purpose                                                                  | Contract                                                                               |
| -------- | ------------------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| `GET`    | `/api/archive`                        | List archived items; accepts type, cursor, and page-size filters.        | [Archive and filtering API specification](../../sprints/sprint-5/api-specification.md) |
| `PUT`    | `/api/tasks/:taskId/archive`          | Archive or restore an owned task.                                        | [Task organization API specification](../tasks/api-specification.md)                   |
| `PUT`    | `/api/projects/:projectId/archive`    | Archive or restore an owned project.                                     | [Project API specification](../projects/api-specification.md)                          |
| `PUT`    | `/api/labels/:labelId/archive`        | Archive or restore an owned label.                                       | [Label API specification](../labels/api-specification.md)                              |
| `PUT`    | `/api/priorities/:priorityId/archive` | Archive or restore an owned priority.                                    | [Priority API specification](../priorities/api-specification.md)                       |
| `PUT`    | `/api/statuses/:statusId/archive`     | Archive or restore an owned status.                                      | [Statuses API specification](../statuses/api-specification.md)                         |
| `DELETE` | `/api/tasks/:taskId`                  | Permanently delete an archived task; returns `200`.                      | [Task API specification](../tasks/api-specification.md)                                |
| `DELETE` | `/api/projects/:projectId`            | Permanently delete an owned project.                                     | [Project API specification](../projects/api-specification.md)                          |
| `DELETE` | `/api/labels/:labelId`                | Permanently delete an owned label.                                       | [Label API specification](../labels/api-specification.md)                              |
| `DELETE` | `/api/priorities/:priorityId`         | Permanently delete an owned priority; task reassignment may be required. | [Priority API specification](../priorities/api-specification.md)                       |
| `DELETE` | `/api/statuses/:statusId`             | Permanently delete an owned status.                                      | [Statuses API specification](../statuses/api-specification.md)                         |

## Common Responses

| Status | Meaning                                                                                                          |
| ------ | ---------------------------------------------------------------------------------------------------------------- |
| `200`  | Archive listing, archive-state update, or task deletion completed.                                               |
| `204`  | Project or label deletion completed.                                                                             |
| `400`  | Invalid query, path parameter, or request body.                                                                  |
| `401`  | Missing or invalid authentication token.                                                                         |
| `404`  | Item is missing or not owned by the caller.                                                                      |
| `409`  | Deletion conflicts with current item state, such as a priority that still has assigned tasks and no replacement. |
