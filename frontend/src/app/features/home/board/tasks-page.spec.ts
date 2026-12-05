import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { SettingsStore } from '../../settings/state/settings.store';
import { clearSettingsCache } from '../../settings/testing/settings-cache';
import { DEFAULT_SETTINGS } from '../../settings/types/user-settings.types';
import { environment } from '../../../../environments/environment';
import { apiProject } from '../../projects/testing/helpers/api-project';
import type { Project } from '../../projects/shared/types/project.types';
import { asApiTask } from '../../tasks/shared/testing/api-task';
import { TasksStore } from '../../tasks/shared/state/tasks.store';
import type { Task } from '../../tasks/shared/types/task.types';
import {
  TASK_QUERY_DEBOUNCE_MS,
  clearSavedTaskFilters,
} from '../../tasks/task-organization/state/task-query.store';
import { TasksPage, homeViewStorageKey } from './tasks-page';

/** Each test starts like a fresh login: no filters or last view saved by an earlier test. */
function forgetSavedTaskState(): void {
  clearSavedTaskFilters();
  for (const section of ['inbox', 'tasks', 'today', 'upcoming', 'overdue']) {
    localStorage.removeItem(homeViewStorageKey(section));
  }
}
import { taskMenuItem } from '../../tasks/shared/testing/task-actions-menu';
import {
  cancelOptionsDialog,
  checkedChoices,
  chooseOption,
  currentView,
  offeredViews,
  optionsDialog,
  optionsInput,
  saveButton,
} from '../../../shared/testing/options-dialog';

const PROJECTS_URL = `${environment.apiBaseUrl}/api/projects`;
const TASKS_URL = `${environment.apiBaseUrl}/api/tasks`;
const LIST_URL = `${TASKS_URL}?status=active&pageSize=100&orderBy=position&orderDirection=asc&page=1`;
const LABELS_URL = `${environment.apiBaseUrl}/api/labels`;
/** The list view also loads its Completed section; these specs leave it empty. */
function flushCompletedSection(http: HttpTestingController): void {
  http
    .match((r) => r.url === TASKS_URL && r.params.get('status') === 'completed')
    .forEach((r) => !r.cancelled && r.flush([]));
}

const STATUSES_URL = `${environment.apiBaseUrl}/api/statuses?isArchived=false`;
const STATUSES = [
  {
    id: 51,
    name: 'Not started',
    color: null,
    category: 'todo',
    isDefault: true,
    sortOrder: 0,
    taskCount: 0,
    isArchived: false,
    archivedAt: null,
  },
];
const INBOX: Project = {
  projectId: 1,
  name: 'Inbox',
  description: null,
  color: null,
  isInbox: true,
  isFavorite: false,
  isArchived: false,
  sortOrder: 0,
};
const DESIGN: Project = {
  projectId: 2,
  name: 'Design',
  description: null,
  color: '#2563EB',
  isInbox: false,
  isFavorite: false,
  isArchived: false,
  sortOrder: 1,
};
const TASK: Task = {
  taskId: 10,
  projectId: DESIGN.projectId,
  priorityId: 1,
  title: 'Review actual project work',
  description: null,
  scheduledDate: null,
  dueDate: '2026-10-02',
  recurrence: 'none',
  recurrenceDays: [],
  recurrenceEndDate: null,
  completedAt: null,
  sortOrder: 0,
  isRecurring: false,
  isArchived: false,
  labels: [],
};

describe('TasksPage', () => {
  let fixture: ComponentFixture<TasksPage>;
  let http: HttpTestingController;

  const element = <T extends HTMLElement>(selector: string) =>
    fixture.nativeElement.querySelector(selector) as T | null;

  function load(tasks: Task[] = [TASK]): void {
    http
      .expectOne(`${PROJECTS_URL}?isArchived=false`)
      .flush([apiProject(INBOX), apiProject(DESIGN)]);
    http.expectOne(`${PROJECTS_URL}?isArchived=true`).flush([]);
    http.expectOne(LIST_URL).flush(tasks.map(asApiTask));
    // The filter bar's label choices.
    http.expectOne(LABELS_URL).flush([]);
    fixture.detectChanges();
  }

  beforeEach(() => {
    forgetSavedTaskState();
    TestBed.configureTestingModule({
      imports: [TasksPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(TasksPage);
    fixture.detectChanges();
  });

  afterEach(() => {
    try {
      flushCompletedSection(http);
      // A new task's form loads the statuses to pick its default; answer any still open.
      http
        .match((r) => r.url.includes('/api/statuses'))
        .forEach((r) => !r.cancelled && r.flush([]));
      http.verify();
    } finally {
      TestBed.resetTestingModule();
    }
  });

  it('loads real projects and tasks from their APIs', () => {
    load();

    expect(element('li.task .title')?.textContent).toContain(TASK.title);
    expect(element('li.task .project')?.textContent).toContain('Design');
    expect(element<HTMLElement>('li.task app-project-icon')?.style.color).toBe('rgb(37, 99, 235)');
    // No Priority column: the checkbox color and screen-reader text carry it.
    expect(element('li.task .priority')).toBeNull();
    expect(element('li.task .visually-hidden')?.textContent).toContain('High priority');
    // No hover tooltip: the circle color shows the priority.
    expect(element('li.task')?.hasAttribute('title')).toBe(false);
    expect(element('li.task app-created-updated-timestamps')).toBeNull();
    expect(element('li.task')?.classList).not.toContain('priority-tint');
    const task = element<HTMLElement>('li.task')!;
    expect(task.style.getPropertyValue('--priority-bg')).toBe('');
    expect(
      element<HTMLInputElement>('.task-checkbox')?.style.getPropertyValue('--priority-accent'),
    ).toBe('#D84A4A');
    expect(element('app-priority-legend')).toBeNull();
  });

  it('completes a task through the task update API', () => {
    load();
    const checkbox = element<HTMLInputElement>('input[type="checkbox"]')!;
    checkbox.checked = true;
    checkbox.dispatchEvent(new Event('change'));

    const request = http.expectOne(`${TASKS_URL}/${TASK.taskId}`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toMatchObject({
      isDone: true,
      doneAt: expect.any(String),
    });
    request.flush({ taskId: TASK.taskId, message: 'Task updated successfully' });
    fixture.detectChanges();

    // It leaves the open list for the Completed section below it.
    expect(element('ul.list:not(.completed-list) li.task')).toBeNull();
    expect(element('.completed-count')?.textContent?.trim()).toBe('1');
  });

  it('opens the new-task dialog for the Inbox project', () => {
    load([]);
    element<HTMLButtonElement>('.new')!.click();
    fixture.detectChanges();
    http.expectOne(LABELS_URL).flush([]);

    expect(TestBed.inject(TasksStore).creating()).toEqual({ projectId: INBOX.projectId });
  });

  it('opens the new-task dialog in the default project chosen in Settings', () => {
    load([]);
    TestBed.inject(SettingsStore).save({ defaultProjectId: DESIGN.projectId }).subscribe();
    http
      .expectOne(`${environment.apiBaseUrl}/api/settings`)
      .flush({ ...DEFAULT_SETTINGS, defaultProjectId: DESIGN.projectId });

    element<HTMLButtonElement>('.new')!.click();
    fixture.detectChanges();
    http.expectOne(LABELS_URL).flush([]);

    expect(TestBed.inject(TasksStore).creating()).toEqual({ projectId: DESIGN.projectId });
    clearSettingsCache();
  });

  it('archives a task instead of deleting it', () => {
    load();
    expect(element('.delete')).toBeNull();
    element<HTMLButtonElement>(`button[aria-label="Actions for ${TASK.title}"]`)!.click();
    fixture.detectChanges();
    taskMenuItem('Archive')!.click();
    fixture.detectChanges();

    const request = http.expectOne(`${TASKS_URL}/${TASK.taskId}/archive`);
    expect(request.request.body).toEqual({ isArchived: true });
    request.flush({ taskId: TASK.taskId, isArchived: true, archivedAt: '2026-11-27T00:00:00Z' });
  });
});

describe('TasksPage filters and sort', () => {
  let fixture: ComponentFixture<TasksPage>;
  let http: HttpTestingController;
  let router: Router;

  const page = () => fixture.nativeElement as HTMLElement;
  const el = <T extends HTMLElement>(selector: string) =>
    page().querySelector(selector) as T | null;
  const titles = () =>
    [...page().querySelectorAll('.task .title')].map((t) => t.textContent?.trim());
  const listUrl = (params = '', status = 'active') =>
    `${TASKS_URL}?status=${status}&pageSize=100${params ? `&${params}` : ''}${
      status !== 'completed' && !params.includes('orderBy=')
        ? '&orderBy=position&orderDirection=asc'
        : ''
    }&page=1`;

  /** Opens the tab at this URL and answers its first requests. */
  async function open(url: string, list: string, tasks: Task[] = [TASK]): Promise<void> {
    await router.navigateByUrl(url);
    fixture = TestBed.createComponent(TasksPage);
    fixture.detectChanges();
    http
      .expectOne(`${PROJECTS_URL}?isArchived=false`)
      .flush([apiProject(INBOX), apiProject(DESIGN)]);
    http.expectOne(`${PROJECTS_URL}?isArchived=true`).flush([]);
    http.expectOne(list).flush(tasks.map(asApiTask));
    http.expectOne(LABELS_URL).flush([{ id: 7, name: 'Study', color: null }]);
    fixture.detectChanges();
  }

  const SECTIONS: Record<string, string> = {
    Priority: '#task-filter-priority',
    Labels: '#task-filter-labels',
    Repeat: '#task-filter-repeat',
    Status: '#task-filter-status',
  };

  /** Opens the filter dialog, answering the statuses it loads the first time. */
  function openFilters(): void {
    page().querySelector<HTMLButtonElement>('app-task-filter-bar .icon-trigger')!.click();
    fixture.detectChanges();
    http.match(STATUSES_URL).forEach((request) => request.flush(STATUSES));
    fixture.detectChanges();
  }

  /** Picks one option in the filter dialog's `section` and saves. */
  async function pick(section: string, option: string): Promise<void> {
    openFilters();
    const input = optionsInput(option, SECTIONS[section]);
    expect(input, `option ${option}`).toBeTruthy();
    input!.click();
    fixture.detectChanges();
    saveButton()!.click();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => {
    forgetSavedTaskState();
    TestBed.configureTestingModule({
      imports: [TasksPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: TASK_QUERY_DEBOUNCE_MS, useValue: 0 },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    try {
      flushCompletedSection(http);
      // A new task's form loads the statuses to pick its default; answer any still open.
      http
        .match((r) => r.url.includes('/api/statuses'))
        .forEach((r) => !r.cancelled && r.flush([]));
      http.verify();
    } finally {
      TestBed.resetTestingModule();
    }
  });

  it('leaves the Project column out of the Inbox, a quick to-do list', async () => {
    await router.navigateByUrl('/?tab=inbox');
    fixture = TestBed.createComponent(TasksPage);
    fixture.detectChanges();
    http
      .expectOne(`${PROJECTS_URL}?isArchived=false`)
      .flush([apiProject(INBOX), apiProject(DESIGN)]);
    http.expectOne(`${PROJECTS_URL}?isArchived=true`).flush([]);
    fixture.detectChanges();
    http
      .expectOne(
        (r) =>
          r.url === TASKS_URL &&
          r.params.get('status') === 'active' &&
          r.params.get('projectId') === String(INBOX.projectId),
      )
      .flush([asApiTask({ ...TASK, projectId: INBOX.projectId })]);
    http.match(LABELS_URL).forEach((r) => r.flush([]));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('li.task .title')?.textContent).toContain(
      TASK.title,
    );
    expect(fixture.nativeElement.querySelector('.list-header .col-project')).toBeNull();
    expect(fixture.nativeElement.querySelector('li.task .project')).toBeNull();
  });

  it('leaves the Project column out of one project’s tasks too', async () => {
    await router.navigateByUrl(`/?tab=tasks&project=${DESIGN.projectId}`);
    fixture = TestBed.createComponent(TasksPage);
    fixture.detectChanges();
    http
      .expectOne(`${PROJECTS_URL}?isArchived=false`)
      .flush([apiProject(INBOX), apiProject(DESIGN)]);
    http.expectOne(`${PROJECTS_URL}?isArchived=true`).flush([]);
    fixture.detectChanges();
    http
      .match(
        (r) =>
          r.url === TASKS_URL &&
          r.params.get('status') === 'active' &&
          r.params.get('projectId') === String(DESIGN.projectId),
      )
      .forEach((r) => !r.cancelled && r.flush([asApiTask(TASK)]));
    http.match(LABELS_URL).forEach((r) => r.flush([]));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('li.task .title')?.textContent).toContain(
      TASK.title,
    );
    expect(fixture.nativeElement.querySelector('.list-header .col-project')).toBeNull();
    expect(fixture.nativeElement.querySelector('li.task .project')).toBeNull();

    openFilters();
    expect(optionsDialog()?.querySelector('#task-filter-project')).toBeNull();
    cancelOptionsDialog();
  });

  it('switches sections without showing the last one’s tasks, and shows a seen list at once', async () => {
    const page = () => fixture.nativeElement as HTMLElement;
    const titles = () =>
      [...page().querySelectorAll('ul.list:not(.completed-list) li.task .title')].map((title) =>
        title.textContent?.trim(),
      );
    const activeList = (projectId: number | null) =>
      http.expectOne(
        (r) =>
          r.url === TASKS_URL &&
          r.params.get('status') === 'active' &&
          r.params.get('projectId') === (projectId === null ? null : String(projectId)),
      );
    const inboxTask = { ...TASK, taskId: 50, title: 'Call mum', projectId: INBOX.projectId };

    await router.navigateByUrl('/?tab=inbox');
    fixture = TestBed.createComponent(TasksPage);
    fixture.detectChanges();
    http
      .expectOne(`${PROJECTS_URL}?isArchived=false`)
      .flush([apiProject(INBOX), apiProject(DESIGN)]);
    http.expectOne(`${PROJECTS_URL}?isArchived=true`).flush([]);
    fixture.detectChanges();
    activeList(INBOX.projectId).flush([asApiTask(inboxTask)]);
    http.match(LABELS_URL).forEach((r) => r.flush([]));
    fixture.detectChanges();
    expect(titles()).toEqual(['Call mum']);

    // A section not seen yet: the loader, never the Inbox's tasks under the Tasks heading.
    await router.navigateByUrl('/?tab=tasks');
    fixture.detectChanges();
    expect(titles()).toEqual([]);
    expect(page().querySelector('app-logo.page-loader:not(.small)')).not.toBeNull();
    activeList(null).flush([asApiTask(TASK)]);
    fixture.detectChanges();
    expect(titles()).toEqual([TASK.title]);

    // Back to the Inbox: its list shows straight away while a fresh copy loads.
    await router.navigateByUrl('/?tab=inbox');
    fixture.detectChanges();
    expect(titles()).toEqual(['Call mum']);
    expect(page().querySelector('app-logo.page-loader:not(.small)')).toBeNull();
    activeList(INBOX.projectId).flush([asApiTask(inboxTask)]);
    fixture.detectChanges();
    expect(titles()).toEqual(['Call mum']);
  });

  it('reloads with the picked filters and keeps them in the URL next to the tab', async () => {
    await open('/?tab=tasks', listUrl());

    await pick('Priority', 'High');
    http.expectOne(listUrl('priority=high')).flush([asApiTask(TASK)]);
    await pick('Status', 'Not started');
    http.expectOne(listUrl('priority=high&statusIds=51')).flush([]);
    fixture.detectChanges();

    expect(router.url).toBe('/?tab=tasks&priorities=high&statusIds=51');
    expect(el('app-task-filter-bar .icon-trigger-badge')?.textContent?.trim()).toBe('2');
  });

  it('filters Tasks by the project selected in the filter dialog', async () => {
    await open('/?tab=tasks', listUrl());
    openFilters();
    optionsInput('Design', '#task-filter-project')!.click();
    fixture.detectChanges();
    saveButton()!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(router.url).toBe('/?tab=tasks&project=2');
    http
      .expectOne(
        (request) =>
          request.url === TASKS_URL &&
          request.params.get('projectId') === '2' &&
          request.params.get('status') === 'active' &&
          request.params.get('page') === '1',
      )
      .flush([asApiTask(TASK)]);
    fixture.detectChanges();
  });

  it('restores filters from the URL on the first load', async () => {
    await open('/?tab=tasks&labelIds=7&recurring=false', listUrl('labelId=7&recurring=false'));

    openFilters();
    expect(checkedChoices(SECTIONS['Labels'])).toEqual(['Study']);
    expect(checkedChoices(SECTIONS['Repeat'])).toEqual(['One-time']);
    cancelOptionsDialog();
  });

  it('keeps the server order when a sort is picked', async () => {
    const LATER = { ...TASK, taskId: 11, title: 'Later task', dueDate: '2026-12-01' };
    await open(
      '/?tab=tasks&orderBy=dueDate&orderDirection=desc',
      listUrl('orderBy=dueDate&orderDirection=desc'),
      [LATER, TASK],
    );

    expect(titles()).toEqual(['Later task', 'Review actual project work']);
    expect(el('app-sort-menu .icon-trigger')?.getAttribute('aria-label')).toContain('Due Date');
  });

  it.each([
    ['Due Date', 'dueDate'],
    ['Start date', 'scheduledDate'],
  ] as const)('requests %s sorting from the API', async (label, field) => {
    await open('/?tab=tasks', LIST_URL);

    el<HTMLButtonElement>('app-sort-menu .icon-trigger')!.click();
    fixture.detectChanges();
    chooseOption(label);
    fixture.detectChanges();
    saveButton()!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(router.url).toBe(`/?tab=tasks&orderBy=${field}`);
    const request = http.expectOne(
      (candidate) => candidate.url === TASKS_URL && candidate.params.get('orderBy') === field,
    );
    request.flush([asApiTask(TASK)]);
    fixture.detectChanges();
  });

  it('defaults to manual ordering and persists cross-project All Tasks moves', async () => {
    await open('/?tab=tasks', LIST_URL, [
      { ...TASK, manualPosition: 2 },
      { ...TASK, taskId: 11, title: 'Another task', manualPosition: 3 },
      { ...TASK, taskId: 12, projectId: 0, title: 'First task', manualPosition: 1 },
    ]);

    el<HTMLButtonElement>('app-sort-menu .icon-trigger')!.click();
    fixture.detectChanges();

    expect(checkedChoices()).toEqual(['Manual']);
    expect(optionsDialog()?.textContent).toContain('Priority');
    expect(page().querySelectorAll('.drag-handle')).toHaveLength(3);
    cancelOptionsDialog();

    fixture.debugElement
      .query(By.css('ul.list'))
      .triggerEventHandler('cdkDropListDropped', { previousIndex: 0, currentIndex: 1 });
    fixture.detectChanges();

    const request = http.expectOne(`${TASKS_URL}/reorder`);
    expect(request.request.body).toEqual({
      projectId: null,
      taskIds: [TASK.taskId, 12, 11],
      scope: 'all',
    });
    request.flush({});
  });

  it('offers to clear the filters when nothing matches them', async () => {
    await open('/?tab=tasks&status=completed', listUrl(), []);

    expect(el('.empty-title')?.textContent?.trim()).toBe('No tasks match these filters.');

    el<HTMLButtonElement>('.clear-filters')!.click();
    await fixture.whenStable();
    http.expectOne(listUrl()).flush([asApiTask(TASK)]);
    fixture.detectChanges();

    expect(router.url).toBe('/?tab=tasks');
    expect(titles()).toEqual(['Review actual project work']);
  });

  it('shows completion history, allowing only today’s tasks to be reopened', async () => {
    const completedToday: Task = { ...TASK, completedAt: new Date().toISOString() };
    const oldCompletion: Task = {
      ...TASK,
      taskId: 11,
      title: 'Earlier completed work',
      completedAt: '2000-01-01T12:00:00.000Z',
    };
    await open('/?tab=completed', listUrl('', 'completed'), [completedToday, oldCompletion]);

    expect(el('#all-tasks-heading')?.textContent?.trim()).toBe('Completed');
    expect(titles()).toEqual([completedToday.title, oldCompletion.title]);
    const rows = [...page().querySelectorAll<HTMLLIElement>('li.completed-task')];
    expect(rows[0].querySelector<HTMLInputElement>('input')?.disabled).toBe(false);
    expect(rows[1].querySelector<HTMLInputElement>('input')?.disabled).toBe(true);
    expect(rows[1].querySelector('a')).toBeNull();
    expect(rows[1].querySelector('.completion-date')?.textContent?.trim()).toBe('2000-01-01');

    rows[0].querySelector<HTMLInputElement>('input')!.click();
    const request = http.expectOne(`${TASKS_URL}/${completedToday.taskId}`);
    expect(request.request.body).toMatchObject({ isDone: false, doneAt: null });
    request.flush({
      id: completedToday.taskId,
      isDone: false,
      doneAt: null,
      position: 0,
    });
    fixture.detectChanges();

    expect(titles()).toEqual([oldCompletion.title]);
  });
});

describe('TasksPage board view', () => {
  let fixture: ComponentFixture<TasksPage>;
  let http: HttpTestingController;
  let router: Router;

  const BOARD_URL = `${TASKS_URL}/board`;
  const page = () => fixture.nativeElement as HTMLElement;
  const el = <T extends HTMLElement>(selector: string) =>
    page().querySelector(selector) as T | null;

  /** Opens the tab at this URL and answers the page's own first requests. */
  async function open(url: string): Promise<void> {
    await router.navigateByUrl(url);
    fixture = TestBed.createComponent(TasksPage);
    fixture.detectChanges();
    http
      .expectOne(`${PROJECTS_URL}?isArchived=false`)
      .flush([apiProject(INBOX), apiProject(DESIGN)]);
    http.expectOne(`${PROJECTS_URL}?isArchived=true`).flush([]);
    http
      .match((request) => request.url === TASKS_URL && request.params.get('status') === 'active')
      .forEach((request) => request.flush([asApiTask(TASK)]));
    http.expectOne(LABELS_URL).flush([]);
    fixture.detectChanges();
    http
      .match(
        (request) =>
          request.url === TASKS_URL &&
          request.params.get('status') === 'active' &&
          request.params.get('page') === '1',
      )
      .forEach((request) => request.flush([asApiTask(TASK)]));
    fixture.detectChanges();
  }

  /** Answers the board's requests for one project, or for every project when null. */
  function flushBoard(projectId: number | null, tasks: Task[], includeDetails = false): void {
    const boardRequest = http.expectOne(
      (r) =>
        r.url === BOARD_URL &&
        r.params.get('projectId') === (projectId === null ? null : String(projectId)) &&
        r.params.get('status') === 'active',
    );
    boardRequest.flush({
      projectId,
      columns: {
        todo: tasks.map((t, position) => ({
          id: t.taskId,
          title: t.title,
          boardStatus: 'todo',
          isDone: false,
          position,
          doneAt: null,
        })),
        inProgress: [],
        done: [],
      },
      counts: { todo: tasks.length, inProgress: 0, done: 0 },
    });
    if (includeDetails) {
      const request = http.expectOne(
        (r) =>
          r.url === TASKS_URL &&
          r.params.get('projectId') === (projectId === null ? null : String(projectId)) &&
          r.params.get('status') === 'active' &&
          r.params.get('page') === '1',
      );
      request.flush(tasks.map(asApiTask));
    }
    fixture.detectChanges();
  }

  beforeEach(() => {
    forgetSavedTaskState();
    TestBed.configureTestingModule({
      imports: [TasksPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: TASK_QUERY_DEBOUNCE_MS, useValue: 0 },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    try {
      flushCompletedSection(http);
      // A new task's form loads the statuses to pick its default; answer any still open.
      http
        .match((r) => r.url.includes('/api/statuses'))
        .forEach((r) => !r.cancelled && r.flush([]));
      http.verify();
    } finally {
      TestBed.resetTestingModule();
    }
  });

  it('offers List, Table, Board and Timeline views and keeps the tab', async () => {
    await open('/?tab=tasks');

    expect(currentView(page())).toBe('List');
    expect(offeredViews(page(), () => fixture.detectChanges())).toEqual([
      'List',
      'Table',
      'Board',
      'Timeline',
    ]);
    expect(el('app-board-view')).toBeNull();
  });

  it('renders the Table view and reloads in the order selected from its header', async () => {
    await open('/?tab=tasks&taskView=table');

    expect(el('app-table-view .title')?.textContent?.trim()).toBe(TASK.title);
    expect(el('app-sort-menu')).toBeNull();

    el<HTMLButtonElement>('app-table-view button[aria-label^="Sort by Title"]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(router.url).toBe('/?tab=tasks&taskView=table&orderBy=title');
    const request = http.expectOne(
      (r) => r.url === TASKS_URL && r.params.get('orderBy') === 'title',
    );
    expect(request.request.params.get('orderDirection')).toBe('asc');
    request.flush([asApiTask(TASK)]);
    fixture.detectChanges();
    expect(el('app-table-view table')).toBeTruthy();
  });

  it("shows every project's timeline and hides the sort", async () => {
    await open('/?tab=tasks&taskView=timeline');
    const request = http.expectOne((r) => r.url === `${TASKS_URL}/timeline`);
    expect(request.request.params.has('projectId')).toBe(false);
    const from = request.request.params.get('from');
    request.flush({ from, to: request.request.params.get('to'), projects: [], undatedCount: 2 });
    fixture.detectChanges();

    expect(el('app-sort-menu')).toBeNull();
    expect(el('#board-project')).toBeNull();
    expect(el('app-timeline-view .empty-title')?.textContent?.trim()).toBe(
      'Nothing scheduled this week.',
    );
    // The link back to the list sets this tab's own view parameter to the list.
    expect(el('app-timeline-view .undated a')?.getAttribute('href')).toBe(
      '/?tab=tasks&taskView=list',
    );
  });

  it('shows every project’s board (All Projects) by default and hides the sort', async () => {
    await open('/?tab=tasks&taskView=board');
    flushBoard(null, [TASK]);

    expect(el('#board-project-value')?.textContent?.trim()).toBe('All Projects');
    el<HTMLButtonElement>('#board-project')!.click();
    fixture.detectChanges();
    expect(
      [...page().querySelectorAll('#board-project-options .option')].map((option) =>
        option.textContent?.trim(),
      ),
    ).toContain('All Projects');
    expect(el('app-board-column .card-title')?.textContent?.trim()).toBe(TASK.title);
    // Each card shows its project on the all-projects board.
    expect(el('app-board-card .project')?.textContent?.trim()).toBe('Design');
    expect(el('app-sort-menu')).toBeNull();
    expect(el('li.task')).toBeNull();
  });

  it('falls back to All Projects when the URL names a project that is gone', async () => {
    await open('/?tab=tasks&taskView=board&boardProject=999');
    flushBoard(null, []);

    expect(el<HTMLSelectElement>('#board-project')!.value).toBe('');
  });

  it('switches the board to another project through the URL', async () => {
    await open('/?tab=tasks&taskView=board');
    flushBoard(null, [TASK]);

    el<HTMLButtonElement>('#board-project')!.click();
    fixture.detectChanges();
    const inboxOption = [
      ...page().querySelectorAll<HTMLElement>('#board-project-options .option'),
    ].find((option) => option.textContent?.trim() === INBOX.name)!;
    inboxOption.querySelector<HTMLInputElement>('input')!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(router.url).toBe(`/?tab=tasks&taskView=board&boardProject=${INBOX.projectId}`);
    flushBoard(INBOX.projectId, [], true);
    expect(el('app-board-view .empty-title')?.textContent?.trim()).toBe('No tasks here yet.');
  });

  it('creates new tasks in the board’s project', async () => {
    await open(`/?tab=tasks&taskView=board&boardProject=${DESIGN.projectId}`);
    flushBoard(DESIGN.projectId, [TASK]);

    el<HTMLButtonElement>('.heading-row .new')!.click();
    fixture.detectChanges();
    http.match(LABELS_URL).forEach((r) => r.flush([]));

    expect(TestBed.inject(TasksStore).creating()).toEqual({ projectId: DESIGN.projectId });
  });
});
