# Dashboard Overview Tests

**Version:** 1.0.0<br>
**Created:** 2026-12-05<br>
**Last Updated:** 2026-12-05

## Test coverage

| Test file                                                                       | Coverage                                                                                      |
| ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `frontend/tests/integration/features/dashboard/dashboard.integration.spec.ts`   | Dashboard cards, three-row previews, View more navigation, auth guard, and Habit points route |
| `frontend/src/app/features/tasks/shared/services/completion-saver.spec.ts`      | Shared completion save, debounce, retry/rollback behavior used by dashboard rows              |
| `frontend/src/app/features/dashboard/shared/services/dashboard.service.spec.ts` | Retained dashboard summary and streak API mappings                                            |

The current dashboard overview is covered by the feature integration suite; the previous Current/Upcoming and Overdue widget unit specs no longer exist.
