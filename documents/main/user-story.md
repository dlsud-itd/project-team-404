# HabitFlow User Stories

**Version:** 1.0.0  
**Created:** 2026-09-24  
**Last Updated:** 2026-12-05

## Account and Access

| ID    | As a ...        | I want to ...                                | So that ...                               | Priority |
| ----- | --------------- | -------------------------------------------- | ----------------------------------------- | -------- |
| US-01 | New user        | Create an account with validated credentials | I can securely use HabitFlow              | Must     |
| US-02 | Registered user | Sign in, restore my session, and sign out    | I can access only my projects and tasks   | Must     |
| US-03 | Registered user | Recover or reset a forgotten password        | I can regain access to my account         | Should   |
| US-04 | Registered user | Update my profile and account settings       | I can keep my account information current | Should   |

## Projects

| ID    | As a ... | I want to ...                                                    | So that ...                                               | Priority |
| ----- | -------- | ---------------------------------------------------------------- | --------------------------------------------------------- | -------- |
| US-10 | User     | Create a project with a name, description, icon, and color       | I can organize tasks around an activity or responsibility | Must     |
| US-11 | User     | Edit, archive, restore, reorder, or permanently remove a project | I can keep my project list accurate and organized         | Must     |
| US-12 | User     | Mark a project as a favorite                                     | I can quickly identify frequently used projects           | Should   |
| US-13 | User     | Switch between projects or the Inbox                             | I can focus on the work that belongs to a specific area   | Must     |
| US-14 | User     | Open a project's tasks from its project card                     | I can move directly to work for that project              | Should   |

## Tasks

| ID    | As a ... | I want to ...                                                                    | So that ...                                                | Priority |
| ----- | -------- | -------------------------------------------------------------------------------- | ---------------------------------------------------------- | -------- |
| US-20 | User     | Create, edit, complete, and delete tasks                                         | I can maintain an accurate task list                       | Must     |
| US-21 | User     | Set optional dates on one-off tasks and a required start date on repeating tasks | I can plan work and maintain a valid recurring schedule    | Must     |
| US-22 | User     | Configure daily, weekly, or monthly recurrence                                   | I can maintain repeating routines without recreating tasks | Must     |
| US-27 | User     | Set a default project and status for new tasks                                   | New work starts in the workflow I use most                 | Should   |
| US-23 | User     | Assign or change a priority                                                      | I can identify the work that needs attention first         | Must     |
| US-24 | User     | Create labels and attach multiple labels to a task                               | I can categorize and filter work across projects           | Must     |
| US-25 | User     | Archive, restore, or permanently remove a task                                   | I can separate inactive work without losing it by accident | Should   |
| US-26 | User     | Reorder tasks by drag and drop in a project or across all tasks                  | I can express personal task order and importance           | Should   |
| US-28 | User     | Use a shared quick-actions menu or hold a task to start it                       | I can update tasks from any view without opening a form    | Should   |

## Views and Planning

| ID    | As a ... | I want to ...                                                                                       | So that ...                                             | Priority |
| ----- | -------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | -------- |
| US-30 | User     | View Today, Overdue, Ongoing, Upcoming, and Completed dashboard cards                               | I can monitor responsibilities at a glance              | Must     |
| US-31 | User     | Switch between List, Table, Board, and Timeline views, with configurable columns and Board grouping | I can choose the most useful representation for my work | Should   |
| US-32 | User     | Inspect scheduled and due tasks in week or month timeline views, with detail cards                  | I can understand schedules and date overlap             | Should   |
| US-33 | User     | Drag timeline dates to reschedule tasks                                                             | I can make date changes visually                        | Could    |
| US-34 | User     | Group Board tasks by status, priority, project, or label                                            | I can organize work using the dimension that fits best  | Should   |
| US-35 | User     | Select a date in the sidebar calendar with pending, completed, or overdue markers                   | I can see tasks due on that date                        | Should   |
| US-36 | User     | Review completed-task history and archive from List/Inbox                                           | I can keep finished work visible or archive it          | Should   |

## Search, Filtering, and Personalization

| ID    | As a ... | I want to ...                                                          | So that ...                                                   | Priority |
| ----- | -------- | ---------------------------------------------------------------------- | ------------------------------------------------------------- | -------- |
| US-40 | User     | Search tasks and projects globally                                     | I can find work quickly                                       | Must     |
| US-41 | User     | Filter tasks by project, priority, label, status, recurrence, and date | I can narrow my view to relevant work                         | Must     |
| US-42 | User     | Sort tasks and keep filter choices in the URL                          | I can repeat or share a useful view                           | Should   |
| US-43 | User     | Customize labels and priority levels                                   | I can align organization with my workflow                     | Should   |
| US-45 | User     | Choose a theme preset and font preferences                             | I can use HabitFlow in my preferred visual mode               | Should   |
| US-46 | User     | Browse and manage archived tasks and projects in the UI                | I can recover or review items without cluttering active views | Should   |
| US-48 | User     | Create, order, archive, and restore task statuses                      | I can maintain task workflows that fit my needs               | Should   |

## Habits and Progress

| ID    | As a ... | I want to ...                                                      | So that ...                                      | Priority |
| ----- | -------- | ------------------------------------------------------------------ | ------------------------------------------------ | -------- |
| US-50 | User     | Earn Habit points by completing tasks, up to the daily cap         | I can recognize consistent progress across tasks | Should   |
| US-51 | User     | View my current and longest daily streaks and recent point history | I can understand my recent progress and best run | Should   |
| US-52 | User     | Open the dedicated Habit points page and grow an HP Pet            | I can celebrate long-term progress               | Should   |

## Acceptance Notes

- All user and project data must remain scoped to the authenticated account.
- Archived, deleted, and inactive items must follow explicit restore or permanent-delete behavior.
- List, Table, Board, and Timeline views must remain synchronized with the same task data.
- Configured statuses are separate from the board's To Do, In Progress, and Done completion categories.
- One-off task dates are optional; recurring tasks require a start date. There is no separate deadline field.
- Completed tasks in the all-Tasks and Inbox Lists can be archived. Only tasks completed today can be undone from the Completed view; older completions are read-only history.
- Mobile and desktop layouts must provide the same core task-management workflows.
