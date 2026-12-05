# Legacy Overdue Tasks API Tests

**Version:** 1.0.0  
**Created:** 2026-09-24  
**Last Updated:** 2026-12-05

## Test coverage

| Test file                                                                                        | Coverage                                                                           |
| ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| `backend/src/features/dashboard/overdue-tasks/overdue-tasks.service.test.ts`                     | Local-date boundary, `asOf` handling, overdue recurring tasks, and mapped response |
| `backend/src/features/dashboard/overdue-tasks/overdue-tasks.controller.test.ts`                  | Controller response and error forwarding                                           |
| `backend/src/features/dashboard/overdue-tasks/validators/overdue-query.validator.test.ts`        | Optional ISO `asOf` validation                                                     |
| `backend/src/features/dashboard/shared/utils/date-window.util.test.ts`                           | Timezone date boundaries                                                           |
| `tests/postman/10-overdue-tasks/Project-Team-404 API - 10-overdue-tasks.postman_collection.json` | Legacy endpoint semantics and auth; not run in this documentation update           |

The former dashboard widget and its frontend tests were removed. The active dashboard UI is covered by [dashboard overview tests](../04-dashboard-overview/tests.md).
