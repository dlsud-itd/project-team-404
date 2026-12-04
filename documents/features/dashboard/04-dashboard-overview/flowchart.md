# 04. View the Dashboard Overview

**Version:** 1.0.0<br>
**Created:** 2026-12-05<br>
**Last Updated:** 2026-12-05

## In simple terms

The authenticated `/dashboard` page loads the user's tasks and groups them into Today, Overdue, Ongoing, Upcoming, and Completed cards. Each card previews up to three tasks and links to the matching Tasks section. Upcoming covers 14 days; Completed covers the last 7 days.

## Flowchart

```mermaid
flowchart TD
    A[Person opens /dashboard] --> B[Auth guard restores session]
    B --> C[GET /api/tasks with status=all]
    C --> D[Load owner's projects for card icons]
    D --> E[Group tasks by date, completion, and configured status category]
    E --> F[Render Today, Overdue, Ongoing, Upcoming, Completed]
    F --> G[Show up to 3 tasks in each card]
    G --> H{Person chooses task action or View more?}
    H -- Complete or open actions --> I[Update task through shared task services]
    H -- View more --> J[Navigate to matching Home Tasks section]
```

## Behavior notes

- The dashboard page uses the task-list and project APIs; the legacy Current/Upcoming and Overdue dashboard endpoints are not used by these cards.
- Ongoing is based on the configured In Progress status category. Other open tasks with a due day fall into Today, Overdue, or Upcoming.
- A recurring task without an end date uses its start/occurrence date for dashboard grouping.
- Quick actions and task completion are available directly from task rows. A saved completion moves the task to its new card.

See the [Dashboard API specification](../api-specification.md) and [tests.md](tests.md).
