# Dashboard Limits Tests

**Version:** 1.0.0  
**Created:** 2026-09-24  
**Last Updated:** 2026-12-04

## Test Matrix

| Test ID         | Test type      | Test file (repository-relative)                                                        | Result | Coverage / notes                                                                                                                                                                                                                           |
| --------------- | -------------- | -------------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| SETTINGS-02-T01 | Unit           | `frontend/src/app/features/settings/config/config-settings.spec.ts`                    | Pass   | per-section dashboard limits, per-view limits, minimum/whole-number validation, save, defaults, and failures                                                                                                                               |
| SETTINGS-02-T02 | Unit           | `frontend/src/app/features/settings/state/settings.store.spec.ts`                      | Pass   | shared limit values and server updates                                                                                                                                                                                                     |
| SETTINGS-02-T03 | Unit           | `frontend/src/app/features/settings/services/settings.service.spec.ts`                 | Pass   | PATCH payload and response                                                                                                                                                                                                                 |
| SETTINGS-02-T04 | Integration    | `frontend/tests/integration/features/settings/settings.integration.spec.ts`            | Pass   | verifies protected settings routes and updates through the real settings store/service with mocked HTTP                                                                                                                                    |
| SETTINGS-02-T05 | API collection | `tests/postman/14-settings/Project-Team-404 API - 14-settings.postman_collection.json` | Fail   | patches task/project limits and rejects out-of-range limits and empty updates (requests 4–5 and 7–10); Not executed: Newman/Postman collections were not run; their documented collection-specific setup and assertions remain unverified. |

## Coverage Notes

The backend validator tests are in `backend/src/features/settings/validators/update-settings.validator.test.ts`. Dashboard Today, Upcoming, and Overdue sections and the List, Table, Board, and Timeline views consume their corresponding saved limits.
