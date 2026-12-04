# Habit Points and HP Pet Tests

**Version:** 1.0.0
**Created:** 2026-09-24
**Last Updated:** 2026-12-05

## Test coverage

| Test file                                                                     | Coverage                                                                            |
| ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `frontend/src/app/features/dashboard/daily-streak/daily-streak-card.spec.ts`  | Daily quota, today's/lifetime points, recent-day presentation, and loading failures |
| `frontend/src/app/features/dashboard/shared/state/daily-streak.store.spec.ts` | Loading and refreshing daily streak data                                            |
| `frontend/src/app/features/dashboard/dashboard-page/dashboard-page.spec.ts`   | Habit points route and daily-streak endpoint                                        |
| `frontend/src/app/features/dashboard/streak-pet/streak-pet.spec.ts`           | HP Pet adoption, naming, renaming, and growth                                       |
| `frontend/src/app/features/dashboard/streak-pet/hp-pet-stage.spec.ts`         | Pet stage thresholds and progress                                                   |
| `frontend/src/app/features/dashboard/streak-pet/hp-pet-float.spec.ts`         | Floating pet behavior                                                               |
| `backend/src/features/dashboard/streaks/daily-streak.util.test.ts`            | Point caps, current/longest streaks, paused dates, and recent-day summary           |
| `frontend/tests/integration/features/dashboard/dashboard.integration.spec.ts` | Current dashboard cards, preview/navigation, access guard, and Habit points route   |

The recurring-task streak endpoint remains available, but its former streak badges and dashboard section are not part of the current interface.
