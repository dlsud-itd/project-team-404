# 05. Select a Project

**Version:** 1.0.0  
**Created:** 2026-09-24  
**Last Updated:** 2026-12-04

## In simple terms

On the Projects page, a person opens a project card to navigate to the Tasks tab with that project selected. The project card displays its icon and color; selecting it is navigation and does not change task ownership.

## Flowchart

```mermaid
flowchart TD
    A[Person opens the Projects page] --> B[Load project cards]
    B --> C[Person opens a project card]
    C --> D[Navigate to Tasks with the project query parameter]
    D --> E[Load tasks filtered to that project]
```

## Data flow walkthrough

Each numbered item describes one file. Opening a project card navigates to `/home?tab=tasks&project=<projectId>`. The Tasks page loads the selected project's tasks and keeps the project filter in URL state. The Inbox card follows the same navigation pattern. See [tests.md](tests.md) for project and task-navigation coverage.
