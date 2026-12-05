# 03. View Habit Points and Grow the HP Pet

**Version:** 1.0.0
**Created:** 2026-09-24
**Last Updated:** 2026-12-05

## In simple terms

The `/streak` Habit points page shows the current and longest streak, points earned today and over time, and a 28-day history. Each currently completed task earns one point on its first completion date, up to five points per day. Vacation periods and days off pause the streak. At 10 lifetime points, the user can adopt and name an HP Pet; it grows at 25 and 50 points.

## Flowchart

```mermaid
flowchart TD
    A[Person opens /streak] --> B[GET /api/dashboard/daily-streak]
    B --> C[Read still-completed tasks and first completion dates]
    C --> D[Apply five-point daily cap and pause calendar]
    D --> E[Return streaks, points, and 28 local dates]
    E --> F[Render Habit points card and HP Pet progress]
    F --> G{At least 10 lifetime HP and no name?}
    G -- Yes --> H[Offer adoption and naming dialog]
    G -- No --> I[Show current pet stage and growth]
    H --> J[Save pet name per account in local storage]
    G --> K[After adoption, show floating pet across signed-in pages]
```

## Data flow walkthrough

- The frontend requests `/api/dashboard/daily-streak`; its response includes the streaks, daily and lifetime points, quota, timezone, and 28 days of `done`, `points`, and `paused` values.
- A task contributes one HP on its earliest completion-event date only while the task remains completed. Each date earns at most five HP; paused days do not break or extend a streak.
- Pet names are stored in browser local storage, keyed by signed-in account. Adoption begins at 10 HP, Teen at 25 HP, Adult at 50 HP.

See [tests.md](tests.md) for the current checked-in daily-streak test coverage.
