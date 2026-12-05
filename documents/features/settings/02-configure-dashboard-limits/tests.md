# Retained Settings Limit API Tests

**Version:** 1.0.0  
**Created:** 2026-09-24  
**Last Updated:** 2026-12-05

## Test coverage

| Test file                                                                    | Coverage                                                                        |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `backend/src/features/settings/validators/update-settings.validator.test.ts` | Supported fields, task-limit bounds, dashboard-project limit, and invalid input |
| `frontend/src/app/features/settings/services/settings.service.spec.ts`       | Settings request body, mapping, and surfaced API failures                       |
| `frontend/src/app/features/settings/state/settings.store.spec.ts`            | Saved settings loading, caching, and updates                                    |

The former Config-page component and its UI tests were removed. The route now redirects to Profile; see the [Settings API specification](../api-specification.md).
