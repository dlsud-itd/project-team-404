# 12. Use Task Quick Actions

**Version:** 1.0.0
**Created:** 2026-09-24
**Last Updated:** 2026-12-04

## In simple terms

The same task actions are available from List, Table, Board, Timeline, Home, and dashboard task rows. Right-clicking or tapping a task opens the menu. Holding a task still for 500 ms moves it to the default In Progress status; pointer movement cancels the hold so dragging and scrolling continue to work.

## Flowchart

```mermaid
flowchart TD
    A[Person opens task actions] --> B{Input method and screen}
    B -- Desktop --> C[Open popover menu]
    B -- Narrow or touch --> D[Open bottom-sheet menu]
    C --> E[Edit, change status/priority/labels, move, reschedule, or archive]
    D --> E
    E --> F[Save through the task API and refresh the view]
    G[Person holds task still for 500 ms] --> H[Set the default In Progress status]
    I[Person checks completion control] --> J[Complete or reopen task]
```

## Actions

- The menu includes Edit, Change status, Priority, Labels, Move to, Reschedule, and Archive.
- Reschedule offers Today, Tomorrow, and Next week. Recurring tasks can be postponed to their next occurrence; one-off tasks can choose a custom date.
- The menu is shared across task views. Each view refreshes its own rows or cards after an action.
- The List view checkbox completes or reopens a task; the same completion control is available in every task view.

See [tests.md](tests.md) for the current focused quick-action and reschedule tests.
