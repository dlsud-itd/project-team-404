# Legacy Current and Upcoming Tasks API Tests

**Version:** 1.0.0  
**Created:** 2026-09-24  
**Last Updated:** 2026-12-05

## Test coverage

| Test file                                                                                                          | Coverage                                                                                           |
| ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| `backend/src/features/dashboard/current-upcoming-tasks/current-upcoming-tasks.service.test.ts`                     | Requested date window and mapped result                                                            |
| `backend/src/features/dashboard/current-upcoming-tasks/current-upcoming-tasks.controller.test.ts`                  | Controller response and error forwarding                                                           |
| `backend/src/features/dashboard/current-upcoming-tasks/validators/current-upcoming-query.validator.test.ts`        | Allowed window lengths and invalid query values                                                    |
| `backend/src/features/dashboard/shared/utils/date-window.util.test.ts`                                             | Timezone date boundaries                                                                           |
| `tests/postman/09-current-upcoming-tasks/Project-Team-404 API - 09-current-upcoming-tasks.postman_collection.json` | Legacy API filters, limits, date windows, and authentication; not run in this documentation update |

The former dashboard widget component and its unit test were removed. The active dashboard UI is covered by [dashboard overview tests](../04-dashboard-overview/tests.md).
