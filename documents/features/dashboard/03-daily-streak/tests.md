# Daily Streak Tests

**Version:** 1.0.0
**Created:** 2026-09-24
**Last Updated:** 2026-12-04

## Test coverage

| Test file                                                                     | Coverage                                                      |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `frontend/src/app/features/dashboard/daily-streak/daily-streak-card.spec.ts`  | Daily streak card and recent-day presentation                 |
| `frontend/src/app/features/dashboard/shared/state/daily-streak.store.spec.ts` | Loading and refreshing daily streak data                      |
| `frontend/src/app/features/dashboard/dashboard-page/dashboard-page.spec.ts`   | Streak page integration with the daily streak endpoint        |
| `backend/src/features/dashboard/streaks/daily-streak.util.test.ts`            | Current/longest streaks, paused dates, and recent-day summary |

These are the current daily-streak tests in the repository; the former per-recurring-task streak badges and streak section are no longer part of the interface.
