# Select Project Tests

**Version:** 1.0.0  
**Created:** 2026-09-24  
**Last Updated:** 2026-12-04

## Test Matrix

| Test ID         | Test type   | Test file (repository-relative)                                             | Result | Coverage / notes                                                              |
| --------------- | ----------- | --------------------------------------------------------------------------- | ------ | ----------------------------------------------------------------------------- |
| PROJECTS-05-T01 | Unit        | `frontend/src/app/features/home/board/tasks-page.spec.ts`                   | Pass   | loading tasks for a selected project and keeping project selection in the URL |
| PROJECTS-05-T02 | Integration | `frontend/tests/integration/features/projects/projects.integration.spec.ts` | Pass   | opening a project card navigates to its filtered task list                    |

## Coverage Notes

Project-card navigation is client-side URL state. The Tasks page then requests that project's tasks through the existing task list API.
