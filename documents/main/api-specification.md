# HabitFlow API Specifications

**Version:** 1.0.0<br>
**Created:** 2026-12-05<br>
**Last Updated:** 2026-12-05

## Overview

This page is an index of the API specifications maintained with each product feature. The feature documents describe endpoints, authentication requirements, request and response behavior, and relevant UI/API distinctions. Use them as the detailed contracts; this index does not duplicate those contracts.

All protected endpoints require a bearer token and operate on resources owned by the authenticated user unless a feature specification says otherwise. Home and Landing are frontend routes and do not have separate API endpoints.

## Feature API specifications

| Area                              | API specification                                         |
| --------------------------------- | --------------------------------------------------------- |
| Authentication and profile        | [Authentication](../features/auth/api-specification.md)   |
| Landing                           | [Landing](../features/landing/api-specification.md)       |
| Home and sidebar calendar         | [Home](../features/home/api-specification.md)             |
| Dashboard and Habit points        | [Dashboard](../features/dashboard/api-specification.md)   |
| Tasks, scheduling, and task views | [Tasks](../features/tasks/api-specification.md)           |
| Projects                          | [Projects](../features/projects/api-specification.md)     |
| Labels                            | [Labels](../features/labels/api-specification.md)         |
| Priorities                        | [Priorities](../features/priorities/api-specification.md) |
| Task statuses                     | [Statuses](../features/statuses/api-specification.md)     |
| Search                            | [Search](../features/search/api-specification.md)         |
| Settings                          | [Settings](../features/settings/api-specification.md)     |
| Archive                           | [Archive](../features/archive/api-specification.md)       |

## Related documentation

- [Project overview and feature scope](project-proposal.md)
- [Database schema](database-schema.md)
- [User stories](user-story.md)
