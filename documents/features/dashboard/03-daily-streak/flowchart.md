# 03. View the Daily Streak

**Version:** 1.0.0
**Created:** 2026-09-24
**Last Updated:** 2026-12-04

## In simple terms

The Streak page shows how many consecutive days the user has completed at least one task, the longest such streak, and a 28-day history. Vacation periods and configured days off are paused and neither break nor extend the streak. A task completion later undone does not count.

## Flowchart

```mermaid
flowchart TD
    A[Person opens the Streak page] --> B[GET /api/dashboard/daily-streak]
    B --> C[Load completed task events and the owner's pause calendar]
    C --> D[Calculate daily streaks in the owner's timezone]
    D --> E[Return current/best streak and 28-day history]
    E --> F[Render daily streak card]
    G[Task completion changes] --> H[Refresh daily streak data]
```

## Data flow walkthrough

- The frontend requests `/api/dashboard/daily-streak` and refreshes the displayed streak after a task completion.
- The backend counts dates with at least one still-completed task, using the account timezone and the same vacation/day-off calendar as streak calculations.
- The response includes current and longest streaks, whether a task was completed today, and the most recent 28 dates with completion and pause flags.

See [tests.md](tests.md) for the current checked-in daily-streak test coverage.
