# HabitFlow Project Proposal

**Version:** 1.0.0  
**Created:** 2026-09-24  
**Last Updated:** 2026-12-05

## 1. Problem Statement

People often struggle to remain consistent with daily responsibilities because tasks, schedules, and recurring routines can be difficult to manage. Traditional task lists help users record work, but they may not clearly show progress, priority, recurrence, or overdue obligations.

HabitFlow combines task management with habit-building support in one application. It gives users a clear structure for organizing work, planning dates, tracking recurring behavior, and reviewing progress.

## 2. General Objective

Develop a web-based habit and task tracker that helps users organize projects and tasks, manage start and end dates, build recurring routines, and monitor their progress.

## 3. Specific Objectives

- Allow users to create and manage projects and tasks.
- Let users assign start and end dates, priorities, configurable statuses, labels, and recurrence.
- Display today's, ongoing, upcoming, overdue, and completed work, daily streak progress, and date-based navigation.
- Support filtered List, Table, Board grouping by status/priority/project/label, and Timeline views.
- Provide filtering, sorting, global search, archive, restore, and drag-and-drop organization.
- Track daily completion streaks and encourage consistent task completion.
- Allow users to customize labels, priorities, statuses, theme presets, and fonts.

## 4. Proposed Solution

HabitFlow is a responsive Angular and TypeScript application backed by a REST API and a structured database. Each authenticated account manages its own projects, tasks, labels, priorities, preferences, and archived items.

Users can organize work in an Inbox or named projects, attach labels and priorities, schedule recurring tasks, and review work through the dashboard or alternate task views. Search and filtering help users narrow large lists, while archive and restore actions keep inactive items available without cluttering active views.

## 5. Core Features

| Area            | Included Features                                                                                                             |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Account         | Registration, login, session handling, password recovery, profile management, and sign out                                    |
| Projects        | Project CRUD, descriptions, icons, colors, favorites, ordering, archiving, and restoration                                    |
| Tasks           | Task CRUD, completion history, start and end dates, recurrence, configurable statuses, and shared quick actions               |
| Organization    | Custom priorities, labels, task-status workflows, and drag-and-drop reordering                                                |
| Dashboard       | Today, overdue, ongoing, upcoming, and completed task cards; Habit points page with daily streak and HP Pet                   |
| Views           | Filterable List, configurable Table columns, Board grouped by status/priority/project/label, and date-range Timeline          |
| Discovery       | Global search, project/date filtering, sorting, and URL-persisted task filters                                                |
| Personalization | Theme presets, font preferences, default project, and project/task ordering                                                   |
| Archive         | UI for archived tasks and projects with individual and bulk actions; API support also covers labels, priorities, and statuses |

## 6. Technology and Delivery

- **Frontend:** Angular, TypeScript, and responsive browser interfaces
- **Backend:** Node.js REST API with authentication and user-scoped authorization
- **Database:** PostgreSQL through Supabase
- **Testing:** Unit, integration, end-to-end, and regression test suites
- **Deployment:** Hosted frontend and backend with repository documentation

## 7. Recent Implemented Enhancements

- Habit points: up to five points per day, daily streak history, and an HP Pet that grows with lifetime points
- Drag-and-drop task reordering within a project or across the complete Tasks list
- Home Tasks tab and Kanban board view
- Global search across tasks and projects
- Archive workflows for tasks and projects in the UI, with archive APIs for labels, priorities, and statuses
- Light and dark theme preferences
- Theme and font preferences
- Configurable task statuses with category defaults, ordering, and archive controls
- Sidebar calendar with task markers and date-filtered navigation; collapsible, reorderable navigation
- Calendar markers distinguish pending, completed, and overdue task dates
- A collapsible completed-task section on the all-Tasks and Inbox Lists, with individual or bulk archive actions
- A Completed Home section for completion history, with earlier dated completions kept read-only
- End-date filters that include recurring tasks by their scheduled occurrence date
- Table column visibility controls and Board grouping by status, priority, project, or label
- Project icon and color picker; project cards navigate to that project's filtered task list
- Shared task quick-actions menu, hold-to-start, and one-off/recurring reschedule actions
- Separate task start/end date filters and project filtering on the Tasks page
- Single-occurrence recurring tasks with configurable intervals and occurrence-aware scheduling
- Gantt-style timeline with week/month views, month-edge navigation, hover detail cards, and layout controls
- Monthly recurrence controls for choosing multiple days of the month, including its last day

## 8. Target Users

HabitFlow is intended for students, professionals, and individuals who want to manage daily tasks and habits in one accessible workspace.

## 9. References

### Todoist

- [Features](https://www.todoist.com/features)
- [Introduction to Projects](https://www.todoist.com/help/articles/introduction-to-projects-TLTjNftLM)
- [Introduction to Recurring Dates](https://www.todoist.com/help/articles/introduction-to-recurring-dates-YUYVJJAV)

### Atomic Habits

- [Official Book Page](https://jamesclear.com/atomic-habits)
- [Four Laws of Behavior Change](https://jamesclear.com/atomic-habits-summary)

### Atoms

- [Atoms Application](https://atoms.jamesclear.com/)
