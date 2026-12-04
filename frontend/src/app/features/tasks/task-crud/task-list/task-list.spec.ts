import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../../../../../environments/environment';
import type { ApiProject, Project } from '../../../projects/shared/types/project.types';
import { asApiTask } from '../../shared/testing/api-task';
import { AppShell } from '../../../../shared/components/app-shell/app-shell';
import type { Task } from '../../shared/types/task.types';
import { TASK_QUERY_DEBOUNCE_MS } from '../../task-organization/state/task-query.store';
import { instantToDate, userTimeZone } from '../../task-scheduling/utils/date-format.util';
import { taskViewStorageKey } from '../../task-views/task-views.store';
import { TaskList } from './task-list';
import { taskMenuItem, taskMenuLabels } from '../../shared/testing/task-actions-menu';
import {
  cancelOptionsDialog,
  checkedChoices,
  currentView,
  offeredViews,
  optionsDialog,
  optionsInput,
  saveButton,
  switchView,
} from '../../../../shared/testing/options-dialog';

const TASKS_URL = `${environment.apiBaseUrl}/api/tasks`;
const PROJECTS_URL = `${environment.apiBaseUrl}/api/projects`;
const LABELS_URL = `${environment.apiBaseUrl}/api/labels`;
const STATUSES_URL = `${environment.apiBaseUrl}/api/statuses?isArchived=false`;
const STATUSES = [
  {
    id: 101,
    name: 'Not started',
    color: null,
    category: 'todo',
    isDefault: true,
    sortOrder: 0,
    taskCount: 0,
    isArchived: false,
    archivedAt: null,
  },
  {
    id: 103,
    name: 'Done',
    color: null,
    category: 'complete',
    isDefault: true,
    sortOrder: 1,
    taskCount: 0,
    isArchived: false,
    archivedAt: null,
  },
];

/** Projects as the API sends them: `id` instead of `projectId`. */
const asApi = ({ projectId, ...rest }: Project): ApiProject => ({ id: projectId, ...rest });
const POSITION_ORDER = 'orderBy=position&orderDirection=asc';
const LIST_URL = `${TASKS_URL}?projectId=10&status=active&pageSize=100&${POSITION_ORDER}`;

const CAPSTONE: Project = {
  projectId: 10,
  createdAt: '2026-10-02T18:00:00.000Z',
  updatedAt: '2026-10-02T19:45:00.000Z',
  name: 'Capstone',
  description: 'Final requirements',
  color: null,
  isInbox: false,
  isFavorite: false,
  isArchived: false,
  sortOrder: 0,
};
const base: Task = {
  taskId: 1,
  projectId: 10,
  priorityId: 3,
  title: 'Write chapter 1',
  description: null,
  scheduledDate: null,
  dueDate: null,
  recurrence: 'none',
  recurrenceDays: [],
  recurrenceEndDate: null,
  completedAt: null,
  sortOrder: 0,
  isRecurring: false,
  isArchived: false,
  labels: [],
};
const CHAPTER = base;
const OUTLINE: Task = { ...base, taskId: 2, title: 'Outline' };
const PROPOSAL: Task = {
  ...base,
  taskId: 3,
  title: 'Proposal',
  completedAt: '2026-10-01T10:00:00Z',
};

describe('TaskList', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  const page = () => harness.routeNativeElement as HTMLElement;
  const el = <T extends HTMLElement>(selector: string) =>
    page().querySelector(selector) as T | null;
  const text = (selector: string) => el(selector)?.textContent?.trim() ?? '';
  const titles = (scope = '') =>
    [...page().querySelectorAll(`${scope} app-task-item .title`)].map((n) => n.textContent?.trim());

  async function open(
    url = '/projects/10/tasks',
    labels: { id: number; name: string; color: string | null }[] = [],
  ): Promise<void> {
    await harness.navigateByUrl(url);
    await harness.fixture.whenStable();
    http
      .match((req) => req.url.startsWith(PROJECTS_URL) && req.params.has('isArchived'))
      .forEach((req) => req.flush([]));
    http.match(LABELS_URL).forEach((req) => req.flush(labels));
    http
      .match((req) => req.url === TASKS_URL && req.params.get('status') === 'all')
      .forEach((req) => req.flush([]));
  }

  function loadWith(tasks: Task[], project: Project | null = CAPSTONE): void {
    if (project) http.expectOne(`${PROJECTS_URL}/${project.projectId}`).flush(asApi(project));
    http.expectOne(LIST_URL).flush(tasks.map(asApiTask));
    harness.detectChanges();
  }

  const SECTIONS: Record<string, string> = {
    Priority: '#task-filter-priority',
    Labels: '#task-filter-labels',
    Due: '#task-filter-end-date',
    Repeat: '#task-filter-repeat',
    Status: '#task-filter-status',
  };

  async function settleHarness(): Promise<void> {
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  /** Opens the filter dialog, answering the statuses it loads the first time. */
  async function openFilters(): Promise<void> {
    el<HTMLButtonElement>('app-task-filter-bar .icon-trigger')!.click();
    harness.detectChanges();
    http.match(STATUSES_URL).forEach((request) => request.flush(STATUSES));
    await settleHarness();
  }

  /** Picks one option in the filter dialog's `section` and saves. */
  async function pick(section: string, option: string): Promise<void> {
    await openFilters();
    const input = optionsInput(option, SECTIONS[section]);
    expect(input, `option ${option}`).toBeTruthy();
    input!.click();
    harness.detectChanges();
    saveButton()!.click();
    await settleHarness();
  }

  /** The ticked options of a filter section, read from the dialog, which is then cancelled. */
  async function picked(section: string): Promise<string[]> {
    await openFilters();
    const choices = checkedChoices(SECTIONS[section]);
    cancelOptionsDialog();
    await settleHarness();
    return choices;
  }

  /** The filter icon's count badge, or null with no filters. */
  const filterCount = () =>
    el('app-task-filter-bar .icon-trigger-badge')?.textContent?.trim() ?? null;
  const sortLabel = () =>
    el('app-task-list app-sort-menu .icon-trigger')?.getAttribute('aria-label') ?? '';

  /** Opens the sort dialog, picks a field and saves. */
  async function sortBy(label: string): Promise<void> {
    el<HTMLButtonElement>('app-task-list app-sort-menu .icon-trigger')!.click();
    harness.detectChanges();
    const input = optionsInput(label);
    expect(input, `sort option ${label}`).toBeTruthy();
    input!.click();
    harness.detectChanges();
    saveButton()!.click();
    await settleHarness();
  }

  /** The sort dialog's picked field and direction; the dialog is then cancelled. */
  async function sortPicked(): Promise<string[]> {
    el<HTMLButtonElement>('app-task-list app-sort-menu .icon-trigger')!.click();
    harness.detectChanges();
    const choices = checkedChoices();
    cancelOptionsDialog();
    await settleHarness();
    return choices;
  }

  /**
   * With no sort picked, the list asks for the project's own (drag-and-drop) order. The board's
   * paged detail requests (`page=`) keep their own order, so they don't.
   */
  const listUrl = (params = '') =>
    `${TASKS_URL}?projectId=10&status=active&pageSize=100${params ? `&${params}` : ''}${
      params.includes('orderBy=') || params.includes('page=') ? '' : `&${POSITION_ORDER}`
    }`;

  /** Opening a project stamps it for the dashboard's "Recently accessed" sort. */
  function flushAccess(): void {
    for (const req of http.match((r) => r.url.endsWith('/access'))) req.flush({});
  }

  beforeEach(async () => {
    // Each project remembers its last view; start every test on the default list.
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        // The popup lives in the top bar, so the list runs inside the shell as it does for real.
        provideRouter([
          {
            path: 'projects/:projectId/tasks',
            component: AppShell,
            children: [{ path: '', component: TaskList }],
          },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
        // Filter changes reload at once instead of after a pause.
        { provide: TASK_QUERY_DEBOUNCE_MS, useValue: 0 },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    try {
      flushAccess();
      http
        ?.match((req) => req.url.startsWith(PROJECTS_URL) && req.params.has('isArchived'))
        .forEach((req) => {
          if (!req.cancelled) req.flush([]);
        });
      http
        ?.match((req) => req.url === TASKS_URL && req.params.get('status') === 'all')
        .forEach((req) => {
          if (!req.cancelled) req.flush([]);
        });
      // A new task's form loads the statuses to pick its default; answer any still open.
      http
        .match((r) => r.url.includes('/api/statuses'))
        .forEach((r) => !r.cancelled && r.flush([]));
      http.verify({ ignoreCancelled: true });
    } finally {
      TestBed.resetTestingModule();
    }
  });

  it('shows a loading state until the list arrives', async () => {
    await open();
    expect(text('[role="status"]')).toBe('Loading tasks…');

    loadWith([CHAPTER]);

    expect(el('.status')).toBeNull();
  });

  it('shows the project name and description as the heading', async () => {
    await open();
    loadWith([]);

    expect(text('h1')).toBe('Capstone');
    expect(text('.subtitle')).toBe('Final requirements');
    expect(el('app-created-updated-timestamps')).not.toBeNull();
    expect(el('a[routerLink="/labels"]')).toBeNull();
  });

  it('lists open tasks in server order and keeps completed tasks off the project page', async () => {
    await open();
    loadWith([OUTLINE, PROPOSAL, CHAPTER]);

    expect(titles('[aria-labelledby="open-heading"]')).toEqual(['Outline', 'Write chapter 1']);
    expect(titles('[aria-labelledby="completed-heading"]')).toEqual([]);
    expect(text('#open-heading')).toBe('To do · 2');
  });

  it('filters by several priorities and a label, sorts, and keeps it all in the URL', async () => {
    await open('/projects/10/tasks', [{ id: 7, name: 'Study', color: null }]);
    loadWith([CHAPTER]);

    await pick('Priority', 'High');
    // One built-in level still uses the Sprint 3 filter.
    http.expectOne(listUrl('priority=high')).flush([asApiTask(CHAPTER)]);
    await pick('Priority', 'Medium');
    http.expectOne(listUrl('priorities=high,medium')).flush([asApiTask(CHAPTER)]);
    expect(await picked('Priority')).toEqual(['High', 'Medium']);

    await pick('Labels', 'Study');
    http
      .expectOne(listUrl('priorities=high,medium&labelId=7'))
      .flush([asApiTask({ ...CHAPTER, labels: [{ labelId: 7, name: 'Study', color: null }] })]);

    await sortBy('Title');
    http
      .expectOne(listUrl('priorities=high,medium&labelId=7&orderBy=title&orderDirection=asc'))
      .flush([asApiTask({ ...CHAPTER, taskId: 2, title: 'A task' }), asApiTask(CHAPTER)]);
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(titles()).toEqual(['A task', 'Write chapter 1']);
    expect(sortLabel()).toBe('Sort tasks: Title');
    expect(filterCount()).toBe('2');
    const url = TestBed.inject(Router).url;
    expect(url).toContain('priorities=high,medium');
    expect(url).toContain('labelIds=7');
    expect(url).toContain('orderBy=title');
  });

  it('restores Sprint 3 filter links and sends them on the first list request', async () => {
    await open('/projects/10/tasks?priority=high&labelId=7&orderBy=title&orderDirection=desc', [
      { id: 7, name: 'Study', color: null },
    ]);
    http.expectOne(`${PROJECTS_URL}/10`).flush(asApi(CAPSTONE));
    http
      .expectOne(listUrl('priority=high&labelId=7&orderBy=title&orderDirection=desc'))
      .flush([asApiTask({ ...CHAPTER, labels: [{ labelId: 7, name: 'Study', color: null }] })]);
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(await picked('Priority')).toEqual(['High']);
    expect(await picked('Labels')).toEqual(['Study']);
    expect(sortLabel()).toBe('Sort tasks: Title');
    expect(await sortPicked()).toEqual(['Title', 'Descending']);
  });

  it('filters by due date, repeat and configured status', async () => {
    await open();
    loadWith([CHAPTER]);
    const today = instantToDate(new Date().toISOString(), userTimeZone());

    await pick('Due', 'Today');
    http.expectOne(listUrl(`dueFrom=${today}&dueTo=${today}`)).flush([]);
    await pick('Repeat', 'Repeating');
    http.expectOne(listUrl(`dueFrom=${today}&dueTo=${today}&recurring=true`)).flush([]);

    await pick('Status', 'Done');
    http
      .expectOne(listUrl(`statusIds=103&dueFrom=${today}&dueTo=${today}&recurring=true`))
      .flush([]);
    expect(await picked('Due')).toEqual(['Today']);
  });

  it('offers to clear the filters when nothing matches them', async () => {
    await open('/projects/10/tasks?status=completed');
    http.expectOne(`${PROJECTS_URL}/10`).flush(asApi(CAPSTONE));
    http.expectOne(LIST_URL).flush([]);
    harness.detectChanges();

    expect(text('.empty-title')).toBe('No tasks match these filters.');
    expect(filterCount()).toBe('1');
    expect(text('app-task-filter-bar [aria-live]')).toBe('1 filter applied');

    el<HTMLButtonElement>('.empty button.new')!.click();
    await harness.fixture.whenStable();
    http.expectOne(LIST_URL).flush([asApiTask(CHAPTER)]);
    harness.detectChanges();

    expect(titles()).toEqual(['Write chapter 1']);
    expect(filterCount()).toBeNull();
    expect(TestBed.inject(Router).url).toBe('/projects/10/tasks');
  });

  it('closes the filter dialog with Escape, changing nothing and returning focus to the icon', async () => {
    await open();
    loadWith([CHAPTER]);
    const trigger = el<HTMLButtonElement>('app-task-filter-bar .icon-trigger')!;
    trigger.focus();

    await openFilters();
    const option = optionsInput('Done', '#task-filter-status')!;
    option.click();
    // The CDK dialog reads keyCode.
    option.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        keyCode: 27,
        bubbles: true,
      } as KeyboardEventInit),
    );
    await settleHarness();

    expect(optionsDialog()).toBeNull();
    expect(document.activeElement).toBe(trigger);
    http.expectNone(LIST_URL);
  });

  describe('new task popup', () => {
    async function openPopup(selector = '.title-row button.new'): Promise<void> {
      el<HTMLButtonElement>(selector)!.click();
      harness.detectChanges();
      // The shell sidebar has already populated the project store.
      http.expectOne(LABELS_URL).flush([]);
      await harness.fixture.whenStable();
      harness.detectChanges();
    }

    function add(title: string): void {
      const input = el<HTMLInputElement>('#task-title')!;
      input.value = title;
      input.dispatchEvent(new Event('input'));
      el('.dialog form')!.dispatchEvent(new Event('submit'));
      harness.detectChanges();
    }

    it('opens over the list with this project picked', async () => {
      await open();
      loadWith([CHAPTER]);
      expect(el('[role="dialog"]')).toBeNull();

      await openPopup();

      expect(el('[role="dialog"]')).toBeTruthy();
      expect(titles()).toEqual(['Write chapter 1']);
      expect(text('#task-project-value')).toContain('Capstone');
    });

    it('adds the task to the list without a reload', async () => {
      await open();
      loadWith([CHAPTER]);
      await openPopup();

      add('Outline');
      http.expectOne(TASKS_URL).flush(asApiTask(OUTLINE));
      harness.detectChanges();

      expect(el('[role="dialog"]')).toBeNull();
      expect(titles()).toEqual(['Write chapter 1', 'Outline']);
    });

    it('opens the new task, in the project it was added to', async () => {
      await open();
      loadWith([CHAPTER]);
      await openPopup();

      add('Outline');
      http.expectOne(TASKS_URL).flush(asApiTask({ ...OUTLINE, projectId: 11 }));
      await harness.fixture.whenStable();

      expect(TestBed.inject(Router).url).toBe('/projects/11/tasks');
      // The new project's list loads, and the new task opens in its edit popup over it.
      http.expectOne(`${PROJECTS_URL}/11`).flush(asApi({ ...CAPSTONE, projectId: 11 }));
      http
        .match((req) => req.url === TASKS_URL && req.params.get('projectId') === '11')
        .forEach((req) => req.flush([asApiTask({ ...OUTLINE, projectId: 11 })]));
      http
        .expectOne(`${TASKS_URL}/${OUTLINE.taskId}`)
        .flush(asApiTask({ ...OUTLINE, projectId: 11 }));
      await harness.fixture.whenStable();
      harness.detectChanges();
      http.match(LABELS_URL).forEach((req) => req.flush([]));

      expect(el<HTMLInputElement>('[role="dialog"] #task-title')?.value).toBe('Outline');
    });
  });

  it('invites the user to add a task when the project has none', async () => {
    await open();
    loadWith([]);

    expect(text('.empty-title')).toBe('No tasks here yet.');

    el<HTMLButtonElement>('.empty button.new')!.click();
    harness.detectChanges();
    http.expectOne(LABELS_URL).flush([]);

    expect(el('[role="dialog"]')).toBeTruthy();
  });

  it('shows an error with a retry action when the list fails', async () => {
    await open();
    http.expectOne(`${PROJECTS_URL}/10`).flush(asApi(CAPSTONE));
    http.expectOne(LIST_URL).flush(null, { status: 500, statusText: 'Server Error' });
    harness.detectChanges();

    expect(text('.load-error p')).toContain('Something went wrong. Please try again.');

    el<HTMLButtonElement>('button.retry')!.click();
    http.expectOne(LIST_URL).flush([asApiTask(CHAPTER)]);
    harness.detectChanges();

    expect(el('.load-error')).toBeNull();
    expect(titles()).toEqual(['Write chapter 1']);
  });

  it('says the project was not found when it does not exist', async () => {
    await open('/projects/99/tasks');
    http
      .expectOne(`${PROJECTS_URL}/99`)
      .flush({ error: 'Project not found' }, { status: 404, statusText: 'Not Found' });
    http
      .expectOne(`${TASKS_URL}?projectId=99&status=active&pageSize=100&${POSITION_ORDER}`)
      .flush([]);
    harness.detectChanges();

    expect(text('.message p')).toBe('Project not found.');
    expect(el('button.new')).toBeNull();
  });

  it('treats a non-numeric project id as not found without a request', async () => {
    await open('/projects/abc/tasks');

    expect(text('.message p')).toBe('Project not found.');
  });

  describe('archive instead of delete', () => {
    beforeEach(async () => {
      await open();
      loadWith([OUTLINE, CHAPTER]);
    });

    it('records that the project was opened', () => {
      const access = http.match(
        (r) => r.url === `${environment.apiBaseUrl}/api/projects/10/access`,
      );
      expect(access).toHaveLength(1);
      expect(access[0].request.method).toBe('PUT');
      access[0].flush({ projectId: 10, lastAccessedAt: '2026-11-27T00:00:00Z' });
    });

    it('has no Delete buttons; Archive is in the task actions menu', () => {
      expect(el('button[aria-label^="Delete"]')).toBeNull();
      el<HTMLButtonElement>('button[aria-label="Actions for Outline"]')!.click();
      harness.detectChanges();
      expect(taskMenuLabels()).toContain('Archive');
      expect(taskMenuLabels()).not.toContain('Delete');
    });

    it('archives a task from its actions menu, hiding it at once', () => {
      el<HTMLButtonElement>('button[aria-label="Actions for Outline"]')!.click();
      harness.detectChanges();
      taskMenuItem('Archive')!.click();
      harness.detectChanges();

      const req = http.expectOne(`${TASKS_URL}/2/archive`);
      expect(req.request.body).toEqual({ isArchived: true });
      req.flush({ taskId: 2, isArchived: true, archivedAt: '2026-11-27T00:00:00Z' });
      harness.detectChanges();
      expect(titles()).toEqual(['Write chapter 1']);
    });
  });

  describe('board view', () => {
    const BOARD_URL = `${TASKS_URL}/board`;

    it('switches between list and board, keeping the filters', async () => {
      await open('/projects/10/tasks?recurring=true');
      http.expectOne(`${PROJECTS_URL}/10`).flush(asApi(CAPSTONE));
      http.expectOne(listUrl('recurring=true')).flush([asApiTask(CHAPTER)]);
      harness.detectChanges();

      expect(currentView(page())).toBe('List');
      expect(offeredViews(page(), () => harness.detectChanges())).toEqual([
        'List',
        'Table',
        'Board',
        'Timeline',
      ]);
      expect(el('app-task-list app-sort-menu')).not.toBeNull();

      switchView('Board', page(), () => harness.detectChanges());
      await harness.fixture.whenStable();
      harness.detectChanges();

      expect(TestBed.inject(Router).url).toBe('/projects/10/tasks?recurring=true&view=board');
      expect(el('app-task-list app-sort-menu')).toBeNull();
      expect(el('app-task-filter-bar')).not.toBeNull();
      // The board loads itself with the same filters; the list is not asked again.
      http.expectOne(`${BOARD_URL}?projectId=10&status=active&recurring=true`).flush({
        projectId: 10,
        columns: { todo: [], inProgress: [], done: [] },
        counts: { todo: 0, inProgress: 0, done: 0 },
      });
      http.expectOne(listUrl('recurring=true&page=1')).flush([]);
      harness.detectChanges();
      expect(text('app-board-view .empty-title')).toBe('No tasks match these filters.');
    });

    it('opens on the board from a link', async () => {
      await open('/projects/10/tasks?view=board');
      http.expectOne(`${PROJECTS_URL}/10`).flush(asApi(CAPSTONE));
      http.expectOne(`${BOARD_URL}?projectId=10&status=active`).flush({
        projectId: 10,
        columns: {
          todo: [
            {
              id: 1,
              title: 'Write chapter 1',
              boardStatus: 'todo',
              isDone: false,
              position: 0,
              doneAt: null,
            },
          ],
          inProgress: [],
          done: [],
        },
        counts: { todo: 1, inProgress: 0, done: 0 },
      });
      http.expectOne(listUrl('page=1')).flush([asApiTask(CHAPTER)]);
      harness.detectChanges();

      expect(el('.page')!.classList).toContain('wide');
      expect(text('app-board-column .card-title')).toBe('Write chapter 1');
      expect(el('app-task-item')).toBeNull();
    });
  });

  describe('timeline view', () => {
    it("opens on the project's timeline from a link, with its filters and no sort", async () => {
      await open('/projects/10/tasks?view=timeline&recurring=true');
      http.expectOne(`${PROJECTS_URL}/10`).flush(asApi(CAPSTONE));
      const request = http.expectOne((r) => r.url === `${TASKS_URL}/timeline`);
      const params = request.request.params;
      expect(params.get('projectId')).toBe('10');
      expect(params.get('recurring')).toBe('true');
      expect(params.get('from')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      request.flush({
        from: params.get('from'),
        to: params.get('to'),
        projects: [
          {
            projectId: 10,
            projectName: 'Capstone',
            projectColor: null,
            bars: [
              {
                id: 1,
                title: 'Write chapter 1',
                projectId: 10,
                projectName: 'Capstone',
                projectColor: null,
                start: params.get('from'),
                end: params.get('from'),
                isDone: false,
                isOverdue: false,
                priority: 'medium',
              },
            ],
          },
        ],
        undatedCount: 0,
      });
      harness.detectChanges();

      expect(el('.page')!.classList).toContain('wide');
      expect(el('app-task-list app-sort-menu')).toBeNull();
      expect(el('app-timeline-bar .title')?.textContent?.trim()).toBe('Write chapter 1');
      expect(el('app-timeline-bar .check')?.getAttribute('role')).toBe('checkbox');
      expect(el('app-task-item')).toBeNull();
    });
  });

  describe('table view', () => {
    const rowTitles = () =>
      [...page().querySelectorAll('app-table-view tbody .title')].map((n) => n.textContent?.trim());

    it('switches from the list to the table without asking the server again', async () => {
      await open('/projects/10/tasks?status=active');
      http.expectOne(`${PROJECTS_URL}/10`).flush(asApi(CAPSTONE));
      http
        .expectOne(`${TASKS_URL}?projectId=10&status=active&pageSize=100&${POSITION_ORDER}`)
        .flush([asApiTask(CHAPTER), asApiTask(OUTLINE)]);
      harness.detectChanges();

      switchView('Table', page(), () => harness.detectChanges());
      await harness.fixture.whenStable();
      harness.detectChanges();

      expect(TestBed.inject(Router).url).toBe('/projects/10/tasks?status=active&view=table');
      expect(rowTitles()).toEqual(['Write chapter 1', 'Outline']);
      expect(el('app-task-item')).toBeNull();
      // The filter bar and sort stay above the table.
      expect(el('app-task-filter-bar')).not.toBeNull();
      expect(el('app-task-list app-sort-menu')).not.toBeNull();
      expect(el('.page')!.classList).toContain('wide');
    });

    it('sorts from a header through the URL and reloads in that order', async () => {
      await open('/projects/10/tasks?view=table');
      loadWith([CHAPTER, OUTLINE]);

      el<HTMLButtonElement>('app-table-view th.col-title button')!.click();
      await harness.fixture.whenStable();

      expect(TestBed.inject(Router).url).toBe('/projects/10/tasks?view=table&orderBy=title');
      http
        .expectOne(listUrl('orderBy=title&orderDirection=asc'))
        .flush([asApiTask(OUTLINE), asApiTask(CHAPTER)]);
      harness.detectChanges();

      expect(rowTitles()).toEqual(['Outline', 'Write chapter 1']);
      expect(el('app-table-view th.col-title')!.getAttribute('aria-sort')).toBe('ascending');
    });

    it('remembers the view for the project', async () => {
      await open('/projects/10/tasks?view=table');
      loadWith([CHAPTER]);

      expect(localStorage.getItem(taskViewStorageKey(10))).toBe('table');
    });

    it('opens a project on the view last used there', async () => {
      localStorage.setItem(taskViewStorageKey(10), 'table');

      await open('/projects/10/tasks');
      loadWith([CHAPTER]);

      expect(TestBed.inject(Router).url).toBe('/projects/10/tasks');
      expect(rowTitles()).toEqual(['Write chapter 1']);
      expect(currentView(page())).toBe('Table');
    });

    it('shows the same empty state as the list', async () => {
      await open('/projects/10/tasks?view=table&status=completed');
      http.expectOne(`${PROJECTS_URL}/10`).flush(asApi(CAPSTONE));
      http.expectOne(LIST_URL).flush([]);
      harness.detectChanges();

      expect(el('app-table-view')).toBeNull();
      expect(text('.empty-title')).toBe('No tasks match these filters.');
    });
  });

  describe('reordering', () => {
    it('saves the new order when a task is moved down', async () => {
      await open();
      loadWith([CHAPTER, { ...OUTLINE, sortOrder: 1 }]);

      el<HTMLButtonElement>('button[aria-label="Move Write chapter 1 down"]')!.click();
      harness.detectChanges();

      const req = http.expectOne(`${TASKS_URL}/reorder`);
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual({ projectId: 10, taskIds: [2, 1] });
      req.flush({});
      harness.detectChanges();

      expect(titles()).toEqual(['Outline', 'Write chapter 1']);
    });

    it('turns reordering off while filtered, saying why', async () => {
      await open('/projects/10/tasks?recurring=false');
      http.expectOne(`${PROJECTS_URL}/10`).flush(asApi(CAPSTONE));
      http
        .expectOne(listUrl('recurring=false'))
        .flush([asApiTask(CHAPTER), asApiTask({ ...OUTLINE, sortOrder: 1 })]);
      harness.detectChanges();

      expect(text('#reorder-hint')).toBe('Clear the filters to reorder tasks.');
      expect(
        el<HTMLButtonElement>('button[aria-label="Move Write chapter 1 down"]')!.disabled,
      ).toBe(true);
      expect(el('.handle')).toBeNull();
    });
  });
});
