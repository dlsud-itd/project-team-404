# Database Schema

**Version:** 1.4.0<br>
**Created:** 2026-09-24  
**Last Updated:** 2026-12-05

[Lucidchart document](https://lucid.app/lucidchart/f9bc6885-894c-41a6-a764-e8d6f279449a/view)

```mermaid
erDiagram
    AUTH_USERS ||--|| TBL_USER : "has profile"
    TBL_USER ||--|| TBL_USER_SETTING : "has settings"
    TBL_USER ||--o{ AUTH_SESSION : "signs in with"
    TBL_USER ||--o{ PASSWORD_RESET_TOKEN : "requests"
    TBL_USER ||--o{ TBL_PROJECT : "owns"
    TBL_USER ||--o{ TBL_TASK : "owns"
    TBL_USER ||--o{ TBL_LABEL : "owns"
    TBL_USER ||--o{ TBL_PRIORITY_LEVEL : "owns"
    TBL_USER ||--o{ TBL_TASK_STATUS : "owns"
    TBL_USER ||--o{ TBL_USER_VACATION_PERIOD : "records"
    TBL_PROJECT |o--o{ TBL_TASK : "contains"
    TBL_TASK_STATUS |o--o{ TBL_TASK : "categorizes"
    TBL_PRIORITY_LEVEL ||--o{ TBL_TASK : "ranks"
    TBL_TASK ||--o{ TBL_TASK_LABEL : "tagged with"
    TBL_LABEL ||--o{ TBL_TASK_LABEL : "applied to"
    TBL_TASK ||--o{ TBL_TASK_COMPLETION : "records completions"

    AUTH_USERS {
        uuid id PK
        text email
        timestamptz last_sign_in_at
        timestamptz created_at
        jsonb raw_user_meta_data
    }
    TBL_USER {
        uuid user_id PK, FK
        varchar(50) username
        varchar(255) email
        varchar(64) timezone
        timestamptz last_login_at
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }
    TBL_USER_SETTING {
        uuid user_id PK, FK
        smallint dashboard_task_limit "NEW"
        integer today_task_limit
        integer upcoming_task_limit
        integer overdue_task_limit
        smallint dashboard_project_limit "NEW"
        jsonb theme
        boolean theme_saved
        varchar(10) font_size "NEW"
        varchar(30) font_family "NEW"
        integer default_project_id
        varchar(20) dashboard_project_sort
        integer list_task_limit
        integer table_task_limit
        integer board_task_limit
        integer timeline_task_limit
        boolean vacation_mode
        integer_array days_off
        timestamptz created_at
        timestamptz updated_at
    }
    AUTH_SESSION {
        uuid id PK
        uuid user_id FK
        char(64) token_hash
        timestamptz expires_at
        timestamptz revoked_at
        timestamptz created_at
    }
    PASSWORD_RESET_TOKEN {
        uuid id PK
        uuid user_id FK
        char(64) token_hash
        timestamptz expires_at
        timestamptz used_at
        timestamptz created_at
    }
    TBL_PRIORITY_LEVEL {
        integer priority_id PK
        uuid user_id FK "NEW"
        varchar(50) name
        char(7) color "NEW"
        integer sort_order
        boolean is_default "NEW"
        timestamptz archived_at
        timestamptz created_at "NEW"
        timestamptz updated_at "NEW"
        timestamptz deleted_at "NEW"
    }
    TBL_PROJECT {
        integer project_id PK
        uuid user_id FK
        varchar(150) name
        varchar(500) description
        char(7) color
        varchar(32) icon
        boolean is_inbox
        boolean is_favorite
        boolean is_archived
        timestamptz archived_at "NEW"
        integer sort_order
        timestamptz last_accessed_at
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }
    TBL_TASK_STATUS {
        integer status_id PK
        uuid user_id FK
        varchar(50) name
        char(7) color
        task_status_category category
        boolean is_default
        integer sort_order
        timestamptz archived_at
        timestamptz created_at
        timestamptz updated_at
    }
    TBL_TASK {
        integer task_id PK
        uuid user_id FK
        integer project_id FK
        integer status_id FK
        integer position
        integer manual_position
        task_board_status board_status
        uuid recurrence_series_id
        integer priority_id FK
        varchar(200) title
        varchar(1000) description
        date scheduled_date
        date due_date
        task_recurrence recurrence
        smallint_array recurrence_days
        smallint recurrence_interval
        date recurrence_anchor_date
        date recurrence_end_date
        boolean is_done
        timestamptz done_at
        timestamptz archived_at "NEW"
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }
    TBL_TASK_COMPLETION {
        integer completion_id PK
        integer task_id FK
        uuid user_id FK
        uuid series_id
        date completed_on
        timestamptz completed_at
    }
    TBL_LABEL {
        integer label_id PK
        uuid user_id FK
        varchar(50) name
        char(7) color
        integer sort_order "NEW"
        timestamptz archived_at "NEW"
        timestamptz created_at
        timestamptz updated_at
    }
    TBL_USER_VACATION_PERIOD {
        integer period_id PK
        uuid user_id FK
        date started_on
        date ended_on
        timestamptz created_at
    }
    TBL_TASK_LABEL {
        integer task_id PK, FK
        integer label_id PK, FK
    }
```

`manual_position` stores the separate all-Tasks manual order; project-scoped task order continues to use `position`. Daily Habit points are derived from completion events for tasks that remain completed. The HP Pet's chosen name is stored in browser local storage per account, not in the database.

## auth.users (Supabase managed)

| Key | Column             | Type        |
| --- | ------------------ | ----------- |
| PK  | id                 | uuid        |
|     | email              | text        |
|     | last_sign_in_at    | timestamptz |
|     | created_at         | timestamptz |
|     | raw_user_meta_data | jsonb       |

## tbl_user (profile)

| Key   | Column        | Type         |
| ----- | ------------- | ------------ |
| PK,FK | user_id       | uuid         |
|       | username      | varchar(50)  |
|       | email         | varchar(255) |
|       | timezone      | varchar(64)  |
|       | last_login_at | timestamptz  |
|       | created_at    | timestamptz  |
|       | updated_at    | timestamptz  |
|       | deleted_at    | timestamptz  |

## tbl_user_setting (new)

| Key   | Column                      | Type            |
| ----- | --------------------------- | --------------- |
| PK,FK | **user_id**                 | **uuid**        |
|       | **dashboard_task_limit**    | **smallint**    |
|       | today_task_limit            | integer         |
|       | upcoming_task_limit         | integer         |
|       | overdue_task_limit          | integer         |
|       | **dashboard_project_limit** | **smallint**    |
|       | **font_size**               | **varchar(10)** |
|       | **font_family**             | **varchar(30)** |
|       | theme                       | jsonb           |
|       | theme_saved                 | boolean         |
|       | default_project_id          | integer         |
|       | dashboard_project_sort      | varchar(20)     |
|       | list_task_limit             | integer         |
|       | table_task_limit            | integer         |
|       | board_task_limit            | integer         |
|       | timeline_task_limit         | integer         |
|       | vacation_mode               | boolean         |
|       | days_off                    | integer[]       |
|       | **created_at**              | **timestamptz** |
|       | **updated_at**              | **timestamptz** |

## auth_session

| Key | Column     | Type        |
| --- | ---------- | ----------- |
| PK  | id         | uuid        |
| FK  | user_id    | uuid        |
|     | token_hash | char(64)    |
|     | expires_at | timestamptz |
|     | revoked_at | timestamptz |
|     | created_at | timestamptz |

## password_reset_token

| Key | Column     | Type        |
| --- | ---------- | ----------- |
| PK  | id         | uuid        |
| FK  | user_id    | uuid        |
|     | token_hash | char(64)    |
|     | expires_at | timestamptz |
|     | used_at    | timestamptz |
|     | created_at | timestamptz |

## tbl_priority_level

| Key | Column          | Type            |
| --- | --------------- | --------------- |
| PK  | priority_id     | **integer**     |
| FK  | **user_id**     | **uuid**        |
|     | name            | varchar(50)     |
|     | **color**       | **char(7)**     |
|     | sort_order      | integer         |
|     | **is_default**  | **boolean**     |
|     | **created_at**  | **timestamptz** |
|     | **updated_at**  | **timestamptz** |
|     | **deleted_at**  | **timestamptz** |
|     | **archived_at** | **timestamptz** |

## tbl_task_status

| Key | Column      | Type                 |
| --- | ----------- | -------------------- |
| PK  | status_id   | integer              |
| FK  | user_id     | uuid                 |
|     | name        | varchar(50)          |
|     | color       | char(7)              |
|     | category    | task_status_category |
|     | is_default  | boolean              |
|     | sort_order  | integer              |
|     | archived_at | timestamptz          |
|     | created_at  | timestamptz          |
|     | updated_at  | timestamptz          |

Statuses are user-defined and grouped into `todo`, `in_progress`, or `complete` categories. Each category has an active default. They are separate from the task board's `todo`, `in_progress`, and `done` completion state.

## tbl_project

| Key | Column           | Type            |
| --- | ---------------- | --------------- |
| PK  | project_id       | integer         |
| FK  | user_id          | uuid            |
|     | name             | varchar(150)    |
|     | description      | varchar(500)    |
|     | color            | char(7)         |
|     | icon             | varchar(32)     |
|     | is_inbox         | boolean         |
|     | is_favorite      | boolean         |
|     | is_archived      | boolean         |
|     | **archived_at**  | **timestamptz** |
|     | sort_order       | integer         |
|     | last_accessed_at | timestamptz     |
|     | created_at       | timestamptz     |
|     | updated_at       | timestamptz     |
|     | deleted_at       | timestamptz     |

## tbl_task

| Key | Column                 | Type              |
| --- | ---------------------- | ----------------- |
| PK  | task_id                | integer           |
| FK  | user_id                | uuid              |
| FK  | project_id             | integer           |
| FK  | status_id              | integer           |
|     | position               | integer           |
|     | manual_position        | integer           |
|     | board_status           | task_board_status |
|     | recurrence_series_id   | uuid              |
| FK  | priority_id            | **integer**       |
|     | title                  | varchar(200)      |
|     | description            | varchar(1000)     |
|     | scheduled_date         | date              |
|     | due_date               | date              |
|     | recurrence             | task_recurrence   |
|     | recurrence_days        | smallint[]        |
|     | recurrence_interval    | smallint          |
|     | recurrence_anchor_date | date              |
|     | recurrence_end_date    | date              |
|     | is_done                | boolean           |
|     | done_at                | timestamptz       |
|     | **archived_at**        | **timestamptz**   |
|     | created_at             | timestamptz       |
|     | updated_at             | timestamptz       |
|     | deleted_at             | timestamptz       |

Recurring completion history is recorded separately in `tbl_task_completion`; completing one occurrence can create the next task in the same recurrence series.
`manual_position` stores the separate all-Tasks manual order; project-scoped task order continues to use `position`.

## tbl_label

| Key | Column          | Type            |
| --- | --------------- | --------------- |
| PK  | label_id        | integer         |
| FK  | user_id         | uuid            |
|     | name            | varchar(50)     |
|     | color           | char(7)         |
|     | **sort_order**  | **integer**     |
|     | **archived_at** | **timestamptz** |
|     | created_at      | timestamptz     |
|     | updated_at      | timestamptz     |

## tbl_task_completion

| Key | Column        | Type        |
| --- | ------------- | ----------- |
| PK  | completion_id | integer     |
| FK  | task_id       | integer     |
| FK  | user_id       | uuid        |
|     | series_id     | uuid        |
|     | completed_on  | date        |
|     | completed_at  | timestamptz |

## tbl_user_vacation_period

| Key | Column     | Type        |
| --- | ---------- | ----------- |
| PK  | period_id  | integer     |
| FK  | user_id    | uuid        |
|     | started_on | date        |
|     | ended_on   | date        |
|     | created_at | timestamptz |

## tbl_task_label

| Key   | Column   | Type    |
| ----- | -------- | ------- |
| PK,FK | task_id  | integer |
| PK,FK | label_id | integer |

## Relationships

| From                           | To                               | Cardinality         | On delete                                                            |
| ------------------------------ | -------------------------------- | ------------------- | -------------------------------------------------------------------- |
| auth.users.id                  | tbl_user.user_id                 | one to one          | cascade                                                              |
| tbl_user.user_id               | tbl_user_setting.user_id         | one to one          | cascade                                                              |
| tbl_user.user_id               | auth_session.user_id             | one to many         | cascade                                                              |
| tbl_user.user_id               | password_reset_token.user_id     | one to many         | cascade                                                              |
| tbl_user.user_id               | tbl_project.user_id              | one to many         | cascade                                                              |
| tbl_user.user_id               | tbl_task.user_id                 | one to many         | cascade                                                              |
| tbl_user.user_id               | tbl_label.user_id                | one to many         | cascade                                                              |
| tbl_user.user_id               | tbl_priority_level.user_id       | one to many         | cascade                                                              |
| tbl_user.user_id               | tbl_task_status.user_id          | one to many         | cascade                                                              |
| tbl_user.user_id               | tbl_user_vacation_period.user_id | one to many         | cascade                                                              |
| tbl_project.project_id         | tbl_task.project_id              | zero or one to many | set null                                                             |
| tbl_task_status.status_id      | tbl_task.status_id               | zero or one to many | set null                                                             |
| tbl_priority_level.priority_id | tbl_task.priority_id             | one to many         | restrict (tasks are moved with reassignTo before a level is deleted) |
| tbl_task.task_id               | tbl_task_label.task_id           | one to many         | cascade                                                              |
| tbl_label.label_id             | tbl_task_label.label_id          | one to many         | cascade                                                              |
| tbl_task.task_id               | tbl_task_completion.task_id      | one to many         | cascade                                                              |

## Current rules

**Archive**

- `archived_at` is null for an active row and holds the time it was archived otherwise. Tasks, projects, labels, priorities, and task statuses can be archived. Only tasks, projects, and labels appear in the combined Archive API; priorities and statuses are managed in Settings.
- `tbl_project.is_archived` is kept for the Sprint 2 API. Check `tbl_project_archived_at_check` keeps it equal to `archived_at is not null`, and check `tbl_project_inbox_not_archived` stops the Inbox from being archived.
- Archived is not deleted: `deleted_at` still marks a soft delete, and an archived row is restored by clearing `archived_at`.

**Priorities and labels**

- Priority levels belong to one user. New users receive High, Medium, and Low in that order, with Low as the default.
- Each user has exactly one `is_default` level (partial unique index), unique level names ignoring case among non-deleted rows, and unique `sort_order` values (deferrable, so levels can be reordered in one transaction).
- A task may only point at a priority level owned by the same user. Deleting a level is a soft delete after its tasks are moved to another level.
- `tbl_label.sort_order` sets the order of labels in Settings, pickers and filters.
- `tbl_project.icon` stores the optional ID of a built-in project icon; the UI supplies a fallback icon when it is null.

**Settings**

- One `tbl_user_setting` row per user, created at sign-up and backfilled for existing users.
- `dashboard_task_limit` is a legacy setting retained for older clients. Current task widgets use `today_task_limit`, `upcoming_task_limit`, and `overdue_task_limit` (default 20 each); task limits have a minimum of 1 and no configured maximum.
- `dashboard_project_limit`: 1–50, default 5.
- `list_task_limit`, `table_task_limit`, `board_task_limit`, and `timeline_task_limit`: view display limits, default 50, 50, 20, and 10 respectively; each has a minimum of 1 and no configured maximum.
- `font_size`: small, medium (default), large or x-large.
- `font_family`: system (default), sans-serif, serif, monospace or atkinson-hyperlegible.
- Theme presets and the default project/dashboard project sort are stored in settings. Vacation Mode and the ISO weekday values in `days_off` support streak preferences; `tbl_user_vacation_period` stores vacation intervals.

**Task statuses and completion**

- `tbl_task.status_id` references an optional user-configured status. Statuses have a category (`todo`, `in_progress`, or `complete`), an order, and a default per category.
- `tbl_task.board_status` is the task's separate board completion state (`todo`, `in_progress`, or `done`). `position` stores task ordering.
- `tbl_task_completion` records completion dates and recurrence series for streak calculations. Recurrence supports intervals and an anchor date in addition to its frequency and selected days.

## Indexes added in Sprint 5

| Table                 | Index                                                                                        | Purpose                |
| --------------------- | -------------------------------------------------------------------------------------------- | ---------------------- |
| tbl_task              | (user_id, project_id, priority_id) where deleted_at is null                                  | Sorting & Filtering    |
| tbl_task              | (user_id, due_date) where deleted_at is null                                                 | Sorting & Filtering    |
| tbl_task_label        | (label_id, task_id)                                                                          | Sorting & Filtering    |
| tbl_project           | (user_id, is_favorite, is_archived)                                                          | Sorting & Filtering    |
| tbl_task              | (user_id, archived_at desc) where deleted_at is null and archived_at is not null             | Archive page           |
| tbl_task              | (user_id, project_id) where deleted_at is null and archived_at is null                       | Active-only task lists |
| tbl_label             | (user_id, archived_at desc) where archived_at is not null                                    | Archive page           |
| tbl_project           | (user_id, archived_at desc) where deleted_at is null and archived_at is not null             | Archive page           |
| tbl_priority_level    | unique (user_id, lower(name)) where deleted_at is null                                       | Labels & Priorities    |
| tbl_priority_level    | unique (user_id) where is_default and deleted_at is null                                     | Labels & Priorities    |
| tbl_label             | (user_id, sort_order)                                                                        | Labels & Priorities    |
| tbl_task, tbl_project | GIN trigram (gin_trgm_ops) on title, description, name, description where deleted_at is null | Search                 |

## Changes from Version 1.1.0

- Added `tbl_user_setting` (Sprint 5 Settings: dashboard load limits, font size and font family).
- `tbl_priority_level` is now per user: added `user_id`, `color`, `is_default`, `created_at`, `updated_at` and `deleted_at`; `priority_id` (and `tbl_task.priority_id`) changed from smallint to integer; the global name check and global unique constraints were replaced by per-user ones (Sprint 5 Labels & Priorities).
- Added `sort_order` to `tbl_label` (Sprint 5 Labels & Priorities).
- Added `archived_at` to `tbl_task`, `tbl_label` and `tbl_project` (Sprint 5 Archive).
- Added the Sprint 5 filter, archive, priority and search indexes listed above.
- Removed `tbl_task.deadline`: a task has a start date (`scheduled_date`) and an end date (`due_date`). Migration `20261128120000_merge_deadline_into_due_date.sql` merged legacy deadlines into `due_date` and added the `(user_id, due_date)` index used by overdue and timeline queries.
- Added configurable task statuses, recurrence intervals and anchors, task board state/position, and completion-event history.
- Extended user settings for theme presets, default project, dashboard project ordering and per-widget/per-view limits, Vacation Mode, and weekly days off; added persisted vacation periods.
- Added optional project icon IDs for project appearance.
- No task notes table: the Task Notes deliverable was removed because tasks already have a description field.
- `auth.users` is managed by Supabase and is outside the Prisma schema; application profiles, sessions, and password-reset tokens are represented by the application tables above.
