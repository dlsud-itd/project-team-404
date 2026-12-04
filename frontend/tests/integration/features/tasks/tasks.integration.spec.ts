import { answerDailyStreak, cancelDialog, clickTaskEdit } from '../../helpers';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  type TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../../../src/app/app.routes';
import { provideSessionRestore } from '../../../../src/app/features/auth/session/auth.guards';
import { authInterceptor } from '../../../../src/app/features/auth/session/auth.interceptor';
import { TOKEN_STORAGE_KEY } from '../../../../src/app/features/auth/session/token-storage.service';
import type { ApiTask } from '../../../../src/app/features/tasks/shared/types/task.types';
import { environment } from '../../../../src/environments/environment';

/**
 * Task Scheduling and Task Organization frontend integration tests (Sprint 3: FE-SCH rows and the
 * priority rows of FE-ORG).
 *
 * The app runs through its real /projects/:projectId/tasks routes behind authGuard: the task list,
 * the + New task popup and the edit page with the real task form, start and end date and
 * recurrence pickers and their validators, TaskService, TaskSchedulingService, TasksStore and
 * authInterceptor. The user is signed in by restoring a stored token and answering
 * GET /api/auth/me, whose timezone the form and task items use. Only the network is faked:
 * HttpTestingController answers with the status codes and bodies of
 * backend/src/features/tasks (toTaskModel, validate-request and load-owned-task middleware).
 */

const AUTH_API = `${environment.apiBaseUrl}/api/auth`;
const PROJECTS_API = `${environment.apiBaseUrl}/api/projects`;
const LABELS_API = `${environment.apiBaseUrl}/api/labels`;
const TASKS_API = `${environment.apiBaseUrl}/api/tasks`;
const TOKEN = 'session-token';

const USER = {
  id: 'user-1',
  username: 'james',
  email: 'james@example.com',
  timezone: 'Asia/Manila',
  inboxProjectId: 1,
};

// Projects as backend/src/features/projects sends them.
const STAMPS = { createdAt: '2026-10-20T00:00:00.000Z', updatedAt: '2026-10-20T00:00:00.000Z' };
const INBOX = {
  id: 1,
  name: 'Inbox',
  description: null,
  color: null,
  isInbox: true,
  isFavorite: false,
  isArchived: false,
  sortOrder: 0,
  ...STAMPS,
};
const CAPSTONE = { ...INBOX, id: 10, name: 'Capstone', isInbox: false, sortOrder: 1 };

/** A task as toTaskModel in backend/src/features/tasks/shared/models/task.model.ts sends it. */
function apiTask(overrides: Partial<ApiTask> = {}): ApiTask {
  return {
    id: 5,
    projectId: CAPSTONE.id,
    title: 'Write report',
    description: null,
    priority: 'low',
    scheduledDate: null,
    dueDate: null,
    recurrence: null,
    recurrenceDays: [],
    recurrenceInterval: 1,
    recurrenceEndDate: null,
    isDone: false,
    doneAt: null,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
    labels: [],
    ...overrides,
  };
}

// A weekly task that ends Friday 20 November.
const SCHEDULED = apiTask({
  scheduledDate: '2026-12-18',
  recurrence: 'weekly',
  recurrenceDays: [1, 4],
  recurrenceInterval: 1,
  recurrenceEndDate: '2026-12-31',
});

const status = (code: number, statusText = 'Error') => ({ status: code, statusText });

describe('Tasks integration (Task Scheduling screens + API)', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;
  let router: Router;

  // The whole document: the edit popup opens in an overlay, outside the harness root.
  const page = () => document.body;
  const el = <T extends HTMLElement>(selector: string) => page().querySelector(selector) as T;
  const all = (selector: string) => [...page().querySelectorAll<HTMLElement>(selector)];
  const text = (selector: string) => el(selector)?.textContent?.trim() ?? '';

  async function settle(): Promise<void> {
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  function type(selector: string, value: string): void {
    // A one-off task's dates wait behind "Add start date" and "Add due date".
    const add = { '#task-scheduled-date': 'Add start date', '#task-due-date': 'Add due date' }[
      selector
    ];
    if (add && !page().querySelector(selector)) {
      [...page().querySelectorAll<HTMLButtonElement>('.add-date')]
        .find((button) => button.textContent?.trim() === add)
        ?.click();
      harness.detectChanges();
    }
    const input = el<HTMLInputElement | HTMLTextAreaElement>(selector);
    if (input instanceof HTMLInputElement && input.hasAttribute('data-date-value')) {
      input.click();
      harness.detectChanges();
      const picker = input.closest('app-date-picker')!;
      const targetMonth = new Date(`${value}T12:00:00`).toLocaleDateString(undefined, {
        month: 'long',
        year: 'numeric',
      });
      for (
        let attempts = 0;
        picker.querySelector('h2')?.textContent?.trim() !== targetMonth;
        attempts++
      ) {
        if (attempts > 24) throw new Error(`Could not navigate the date picker to ${targetMonth}`);
        const currentMonth = new Date(`${picker.querySelector('h2')!.textContent} 1`);
        const target = new Date(`${targetMonth} 1`);
        picker
          .querySelector<HTMLButtonElement>(
            `button[aria-label="${target < currentMonth ? 'Previous' : 'Next'} month"]`,
          )!
          .click();
        harness.detectChanges();
      }
      picker.querySelector<HTMLButtonElement>(`[data-date="${value}"]`)!.click();
      harness.detectChanges();
      return;
    }
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    harness.detectChanges();
  }

  function click(selector: string): void {
    el<HTMLElement>(selector).click();
    harness.detectChanges();
  }

  const RADIO_LABELS: Record<string, string> = {
    none: 'Never',
    daily: 'Daily',
    weekly: 'Weekly',
    monthly: 'Monthly',
    date: 'Date',
  };

  /**
   * The radio in a group whose label reads like the value. Angular's radio directive takes
   * [value] as an input, so the input element itself carries no value to select by.
   */
  function radio(name: string, value: string): HTMLInputElement {
    return all(`input[type="radio"][name="${name}"]`).find(
      (input) => input.parentElement?.textContent?.trim() === RADIO_LABELS[value],
    ) as HTMLInputElement;
  }

  function repeat(value: 'none' | 'daily' | 'weekly' | 'monthly'): void {
    radio('task-recurrence', value).click();
    harness.detectChanges();
  }

  function endsOnDate(): void {
    radio('task-recurrence-ends', 'date').click();
    harness.detectChanges();
  }

  function toggleDay(name: string): void {
    click(`input[type="checkbox"][aria-label="${name}"]`);
  }

  function checkedDays(): string[] {
    return all('.weekdays input[type="checkbox"]')
      .filter((box) => (box as HTMLInputElement).checked)
      .map((box) => box.getAttribute('aria-label')!);
  }

  function dateValue(selector: string): string | undefined {
    return el<HTMLInputElement>(selector).dataset['dateValue'];
  }

  async function submit(): Promise<void> {
    el<HTMLFormElement>('app-task-form form').dispatchEvent(new Event('submit'));
    await settle();
  }

  /** Signs in the way a page load does: a stored token that GET /api/auth/me accepts. */
  async function startSignedIn(user: object = USER): Promise<void> {
    localStorage.setItem(TOKEN_STORAGE_KEY, TOKEN);
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
    http.expectOne(`${AUTH_API}/me`).flush(user);
  }

  function expectTaskList(projectId: number, status = 'active'): TestRequest {
    const req = http.expectOne(
      (r) =>
        r.method === 'GET' && r.url === TASKS_API && r.params.get('projectId') === `${projectId}`,
    );
    expect(req.request.params.get('status')).toBe(status);
    return req;
  }

  /** Answers whatever the task pages still asked for, with `tasks` as the project's list. */
  function answerTaskPages(tasks: ApiTask[]): void {
    http
      .match((r) => r.method === 'GET' && r.url === PROJECTS_API)
      .forEach(
        (r) =>
          !r.cancelled &&
          r.flush(r.request.params.get('isArchived') === 'true' ? [] : [INBOX, CAPSTONE]),
      );
    http
      .match((r) => r.method === 'GET' && r.url === `${PROJECTS_API}/${CAPSTONE.id}`)
      .forEach((r) => !r.cancelled && r.flush(CAPSTONE));
    http
      .match((r) => r.method === 'GET' && r.url === TASKS_API && r.params.has('projectId'))
      .forEach((r) => !r.cancelled && r.flush(tasks));
    http
      .match((r) => r.method === 'GET' && r.url === TASKS_API && r.params.get('status') === 'all')
      .forEach((r) => !r.cancelled && r.flush([]));
    http.match(LABELS_API).forEach((r) => !r.cancelled && r.flush([]));
    http.match((r) => r.url.includes('/api/statuses')).forEach((r) => !r.cancelled && r.flush([]));
  }

  /**
   * A new task opens in its edit popup over its project's list: checks the app went there,
   * answers the list (with the new task) and the popup, then closes the popup so a test can
   * check how the task shows in the list.
   */
  async function followNewTask(created: ApiTask): Promise<void> {
    await settle();
    expect(router.url).toBe(`/projects/${created.projectId}/tasks`);
    answerTaskPages([created]);
    await settle();
    http
      .match((r) => r.method === 'GET' && r.url === `${TASKS_API}/${created.id}`)
      .forEach((r) => !r.cancelled && r.flush(created));
    await settle();
    answerTaskPages([created]);
    await settle();
    expect(el('[role="dialog"] app-task-form')).toBeTruthy();
    cancelDialog();
    await settle();
    answerTaskPages([created]);
    await settle();
  }

  /** Opens a project's task list and answers its project and task requests. */
  async function openList(tasks: ApiTask[] = []): Promise<void> {
    await harness.navigateByUrl(`/projects/${CAPSTONE.id}/tasks`);
    await settle();
    http
      .match((request) => request.method === 'GET' && request.url === PROJECTS_API)
      .forEach((request) =>
        request.flush(request.request.params.get('isArchived') === 'true' ? [] : [INBOX, CAPSTONE]),
      );
    http.expectOne(LABELS_API).flush([]);
    http.expectOne(`${PROJECTS_API}/${CAPSTONE.id}`).flush(CAPSTONE);
    expectTaskList(CAPSTONE.id).flush(tasks);
    http
      .match(
        (req) =>
          req.url === TASKS_API &&
          req.params.get('status') === 'all' &&
          !req.params.has('recurring'),
      )
      .forEach((req) => req.flush([]));
    await settle();
  }

  /** Answers the project picker's GET /api/projects if the form asked for it. */
  function answerProjects(labels: { id: number; name: string; color: string | null }[] = []): void {
    http
      .match((req) => req.url === PROJECTS_API)
      .forEach((req) =>
        req.flush(req.request.params.get('isArchived') === 'true' ? [] : [INBOX, CAPSTONE]),
      );
    http.match(LABELS_API).forEach((req) => req.flush(labels));
  }

  /** Opens the + New task popup from the list. */
  async function openNewTask(
    labels: { id: number; name: string; color: string | null }[] = [],
  ): Promise<void> {
    click('app-task-list button.new');
    await settle();
    answerProjects(labels);
    await settle();
    expect(el('[role="dialog"] app-task-form')).toBeTruthy();
  }

  /** Opens a task's edit popup from the list and answers its GET /api/tasks/:id. */
  async function openEdit(task: ApiTask = SCHEDULED): Promise<void> {
    if (!router.url.startsWith(`/projects/${CAPSTONE.id}/tasks`)) await openList([task]);
    await clickTaskEdit(task.title, settle);
    answerProjects();
    const req = http.expectOne(`${TASKS_API}/${task.id}`);
    expect(req.request.method).toBe('GET');
    req.flush(task);
    http
      .match(
        (candidate) =>
          candidate.url === TASKS_API &&
          candidate.params.get('status') === 'all' &&
          !candidate.params.has('recurring'),
      )
      .forEach((candidate) => candidate.flush([]));
    await settle();
    // The labels field loads its list once the edit form shows.
    http.match(LABELS_API).forEach((req) => req.flush([]));
    await settle();
  }

  function expectPut(path: string): TestRequest {
    const req = http.expectOne(`${TASKS_API}/${SCHEDULED.id}/${path}`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.headers.get('Authorization')).toBe(`Bearer ${TOKEN}`);
    return req;
  }

  function itemMeta(): string {
    return text('app-task-item .meta').replace(/\s+/g, ' ');
  }

  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideSessionRestore(),
      ],
    }).compileComponents();
  });

  afterEach(() => {
    try {
      // Opening a project stamps it for the dashboard's "Recently accessed" sort.
      http?.match((r) => r.url.endsWith('/access'));
      http
        ?.match(
          (r) =>
            r.url === TASKS_API && r.params.get('status') === 'all' && !r.params.has('recurring'),
        )
        .forEach((req) => req.flush([]));
      // A new task's form loads the statuses to pick its default; answer any still open.
      if (http)
        http
          .match((r) => r.url.includes('/api/statuses'))
          .forEach((r) => !r.cancelled && r.flush([]));
      if (http) {
        answerDailyStreak(http);
        http.verify();
      }
    } finally {
      TestBed.resetTestingModule();
    }
  });

  // Case 1: the pickers' values reach the API in the backend's formats.
  describe('Sending the schedule', () => {
    // FE-SCH-01, FE-SCH-02, FE-SCH-05, FE-SCH-10
    it('creates a task with its due date and weekly recurrence and shows it in the list', async () => {
      await startSignedIn();
      await openList();
      await openNewTask();

      type('#task-title', 'Gym');
      type('#task-scheduled-date', '2026-12-18');
      repeat('weekly');
      // A new weekly repeat starts on the selected due date's weekday (Friday).
      expect(checkedDays()).toEqual(['Friday']);
      toggleDay('Monday');
      endsOnDate();
      type('#task-recurrence-end-date', '2026-12-31');
      expect(text('app-recurrence-picker .summary')).toBe(
        'Repeats every week on Mon and Fri, until Dec 31',
      );
      await submit();

      const req = http.expectOne(TASKS_API);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({
        projectId: CAPSTONE.id,
        priority: 'medium',
        title: 'Gym',
        description: null,
        scheduledDate: '2026-12-18',
        dueDate: null,
        recurrence: 'weekly',
        recurrenceDays: [1, 5],
        recurrenceInterval: 1,
        recurrenceEndDate: '2026-12-31',
      });
      const created = apiTask({
        id: 6,
        title: 'Gym',
        scheduledDate: '2026-12-18',
        dueDate: null,
        recurrence: 'weekly',
        recurrenceDays: [1, 5],
        recurrenceInterval: 1,
        recurrenceEndDate: '2026-12-31',
      });
      req.flush(created, status(201, 'Created'));
      await followNewTask(created);

      expect(el('[role="dialog"]')).toBeNull();
      expect(text('app-task-item .title')).toBe('Gym');
      // A repeat is due on its occurrence day, as the task form labels it.
      expect(itemMeta()).toContain('Due Dec 18');
      expect(text('app-task-item .badge')).toBe('Every week on Mon and Fri, until Dec 31');
    });

    // FE-SCH-02, FE-SCH-05, FE-SCH-10
    it('saves changed dates and recurrence through the scheduling routes, one after another', async () => {
      await startSignedIn();
      await openEdit();

      expect(dateValue('#task-scheduled-date')).toBe('2026-12-18');
      expect(el<HTMLInputElement>('#task-due-date')).toBeNull();
      expect(checkedDays()).toEqual(['Monday', 'Thursday']);
      expect(dateValue('#task-recurrence-end-date')).toBe('2026-12-31');
      // Nothing changed yet, so there is nothing to save.
      expect(el<HTMLButtonElement>('button[type="submit"]').disabled).toBe(true);

      type('#task-scheduled-date', '2026-12-19');
      repeat('daily');
      await submit();

      // Details did not change, so only the schedule routes are called, in order.
      const scheduled = expectPut('schedule');
      expect(scheduled.request.body).toEqual({ scheduledDate: '2026-12-19' });
      http.expectNone(`${TASKS_API}/${SCHEDULED.id}/due-date`);
      scheduled.flush({ ...SCHEDULED, scheduledDate: '2026-12-19' });
      await settle();

      const recurrence = expectPut('recurrence');
      // Switching from weekly drops the weekdays; the end date is kept.
      expect(recurrence.request.body).toEqual({
        recurrence: 'daily',
        recurrenceDays: [],
        recurrenceInterval: 1,
        recurrenceEndDate: '2026-12-31',
      });
      recurrence.flush({
        ...SCHEDULED,
        scheduledDate: '2026-12-19',
        dueDate: null,
        recurrence: 'daily',
        recurrenceDays: [],
      });
      await settle();

      // Saved: the popup closes.
      expect(el('[role="dialog"]')).toBeNull();
    });
  });

  // Case 2: validators stop bad schedules before they reach the API.
  describe('Validation', () => {
    // FE-SCH-03
    it('does not allow choosing an end date before the start date', async () => {
      await startSignedIn();
      await openList();
      await openNewTask();

      type('#task-title', 'Essay');
      type('#task-scheduled-date', '2026-12-20');
      type('#task-due-date', '2026-12-18');

      expect(dateValue('#task-due-date')).toBe('');
      expect(
        el<HTMLInputElement>('#task-due-date')
          .closest('app-date-picker')!
          .querySelector<HTMLButtonElement>('[data-date="2026-12-18"]')!.disabled,
      ).toBe(true);

      // The same day is allowed.
      type('#task-due-date', '2026-12-20');
      await submit();
      const created = apiTask({ id: 7, title: 'Essay' });
      http.expectOne(TASKS_API).flush(created, status(201, 'Created'));
      await followNewTask(created);
    });

    // FE-SCH-03
    it('requires a selected weekday before saving a repeating task', async () => {
      await startSignedIn();
      await openList();
      await openNewTask();

      type('#task-title', 'Stretch');
      repeat('weekly');
      expect(el('#task-due-date')).toBeNull();
      toggleDay(checkedDays()[0]);
      expect(text('#task-recurrence-days-status')).toBe('Pick at least one day.');

      await submit();
      http.expectNone(TASKS_API);
    });

    // FE-SCH-03
    it("does not allow a repeat-until date before the task's start date", async () => {
      await startSignedIn();
      await openList();
      await openNewTask();

      type('#task-title', 'Read');
      type('#task-scheduled-date', '2026-12-20');
      repeat('daily');
      endsOnDate();
      type('#task-recurrence-end-date', '2026-12-19');

      expect(dateValue('#task-recurrence-end-date')).toBe('');
      expect(
        el<HTMLInputElement>('#task-recurrence-end-date')
          .closest('app-date-picker')!
          .querySelector<HTMLButtonElement>('[data-date="2026-12-19"]')!.disabled,
      ).toBe(true);
      http.expectNone(TASKS_API);
    });
  });

  // Case 3: clearing sends null (or 'none'), which the backend treats as "remove".
  describe('Clearing the schedule', () => {
    // FE-SCH-02, FE-SCH-05, FE-SCH-10
    it('removes a recurrence without adding a separate end date', async () => {
      await startSignedIn();
      await openEdit();

      repeat('none');
      expect(el('.ends')).toBeNull();
      expect(el('app-recurrence-picker .summary')).toBeNull();
      await submit();

      const recurrence = expectPut('recurrence');
      expect(recurrence.request.body).toEqual({
        recurrence: 'none',
        recurrenceDays: [],
        recurrenceInterval: 1,
        recurrenceEndDate: null,
      });
      recurrence.flush(
        apiTask({
          ...SCHEDULED,
          recurrence: null,
          recurrenceDays: [],
          recurrenceEndDate: null,
        }),
      );
      await settle();

      // Saved: the popup closes.
      expect(el('[role="dialog"]')).toBeNull();
    });

    // FE-SCH-10
    it('clears only the end date when only the end date changed', async () => {
      await startSignedIn();
      const nonRecurring = {
        ...SCHEDULED,
        recurrence: 'none' as const,
        scheduledDate: '2026-11-18',
        dueDate: '2026-11-20',
      };
      await openEdit(nonRecurring);

      // A one-off task's start date is optional now, so it can be cleared too; only the due date is.
      expect(el('#task-scheduled-date')).toBeTruthy();
      click('button[aria-label="Clear due date"]');
      await submit();

      const due = expectPut('due-date');
      expect(due.request.body).toEqual({ dueDate: null });
      due.flush({ ...nonRecurring, dueDate: null });
      await settle();

      http.expectNone(`${TASKS_API}/${SCHEDULED.id}/schedule`);
      http.expectNone(`${TASKS_API}/${SCHEDULED.id}/recurrence`);
      // Saved: the popup closes.
      expect(el('[role="dialog"]')).toBeNull();
    });
  });

  // Case 4: recurring tasks say how they repeat.
  describe('Recurrence labels', () => {
    // FE-SCH-05
    it.each([
      [{ recurrence: 'daily' as const, dueDate: '2026-11-20' }, 'Every day'],
      [{ recurrence: 'monthly' as const, dueDate: '2026-11-20' }, 'Every month'],
      [
        {
          recurrence: 'weekly' as const,
          dueDate: '2026-11-20',
          recurrenceDays: [1, 3, 5] as never,
        },
        'Every week on Mon, Wed and Fri',
      ],
      [
        {
          recurrence: 'weekly' as const,
          dueDate: '2026-11-20',
          recurrenceDays: [2] as never,
          recurrenceEndDate: '2026-12-31',
        },
        'Every week on Tue, until Dec 31',
      ],
    ])('shows %o as "%s" in the list', async (fields, label) => {
      await startSignedIn();
      await openList([apiTask(fields), apiTask({ id: 8, title: 'One-off' })]);

      const [recurring, oneOff] = all('app-task-item');
      expect(recurring.querySelector('.badge')?.textContent?.trim()).toBe(label);
      expect(oneOff.querySelector('.badge')).toBeNull();
    });
  });

  // Case 5: start and end dates are calendar days, so they read the same in every timezone.
  describe('Timezone', () => {
    const SPAN = apiTask({ scheduledDate: '2026-11-18', dueDate: '2026-11-20' });

    // FE-SCH-07
    it.each(['Asia/Manila', 'Europe/London', 'Pacific/Honolulu'])(
      'shows the same start and end dates for a %s user',
      async (timezone) => {
        await startSignedIn({ ...USER, timezone });
        await openList([SPAN]);

        expect(itemMeta()).toContain('Starts Nov 18');
        expect(itemMeta()).toContain('Ends Nov 20');

        await openEdit(SPAN);
        expect(dateValue('#task-scheduled-date')).toBe('2026-11-18');
        expect(dateValue('#task-due-date')).toBe('2026-11-20');
      },
    );

    // FE-SCH-07
    it('sends the end date as the calendar day picked', async () => {
      await startSignedIn({ ...USER, timezone: 'Pacific/Honolulu' });
      await openList();
      await openNewTask();

      type('#task-title', 'Submit');
      type('#task-due-date', '2026-12-20');
      await submit();

      const req = http.expectOne(TASKS_API);
      expect(req.request.body.dueDate).toBe('2026-12-20');
      const created = apiTask({ id: 9, title: 'Submit', dueDate: '2026-12-20' });
      req.flush(created, status(201, 'Created'));
      await followNewTask(created);
      expect(itemMeta()).toContain('Ends Dec 20');
    });
  });

  // Case 6: completing a recurring task.
  describe('Completing a recurring task', () => {
    // FE-SCH-08: the Scheduling spec's PUT /api/tasks/{taskId}/complete (IV.D), which returns the
    // next occurrence, is not in the backend or frontend yet, and the task list has no complete
    // control. Write this test when that route exists.
    it.todo('shows the next occurrence returned by the API after completing a recurring task');
  });

  // Case 7: error responses.
  describe('Errors', () => {
    // FE-SCH-06
    it('shows a 400 on the field it is about and keeps the edits and the saved task', async () => {
      await startSignedIn();
      await openEdit();

      type('#task-scheduled-date', '2026-12-19');
      await submit();

      // Body from validate-request.middleware.ts with the schedule route's message.
      expectPut('schedule').flush(
        {
          error: 'Invalid scheduled date',
          details: [{ field: 'scheduledDate', message: 'Invalid string' }],
        },
        status(400, 'Bad Request'),
      );
      await settle();

      expect(text('#task-scheduled-date-status')).toBe('Invalid scheduled date');
      expect(el('#task-scheduled-date').getAttribute('aria-invalid')).toBe('true');
      expect(dateValue('#task-scheduled-date')).toBe('2026-12-19');
      expect(el('.form-notice')).toBeNull();

      // Editing the field clears the server's message.
      type('#task-scheduled-date', '2026-12-20');
      expect(text('#task-scheduled-date-status')).toBe('');
    });

    // FE-SCH-06
    it('keeps an earlier part of the schedule that saved when a later part fails', async () => {
      await startSignedIn();
      await openEdit(
        apiTask({
          ...SCHEDULED,
          recurrence: null,
          recurrenceDays: [],
          scheduledDate: '2026-12-18',
          dueDate: '2026-12-20',
        }),
      );

      type('#task-scheduled-date', '2026-12-19');
      type('#task-due-date', '2026-12-23');
      await submit();

      expectPut('schedule').flush({ ...SCHEDULED, recurrence: null, scheduledDate: '2026-12-19' });
      await settle();
      expectPut('due-date').flush({ error: 'Internal server error' }, status(500));
      await settle();

      expect(text('.form-error')).toBe('Something went wrong. Please try again.');

      // Only the end date is left to save.
      await submit();
      const retry = expectPut('due-date');
      expect(retry.request.body).toEqual({ dueDate: '2026-12-23' });
      http.expectNone(`${TASKS_API}/${SCHEDULED.id}/schedule`);
      retry.flush({
        ...SCHEDULED,
        recurrence: null,
        scheduledDate: '2026-12-19',
        dueDate: '2026-12-23',
      });
      await settle();
      // Saved: the popup closes.
      expect(el('[role="dialog"]')).toBeNull();
    });

    // FE-SCH-09
    it('shows "Task not found." on a 404 and reloads the project\'s tasks', async () => {
      await startSignedIn();
      await openEdit(
        apiTask({ ...SCHEDULED, recurrence: null, recurrenceDays: [], dueDate: null }),
      );

      // The task has no start date, so any end date is valid.
      type('#task-due-date', '2026-12-19');
      await submit();
      expectPut('due-date').flush({ error: 'Task not found' }, status(404, 'Not Found'));
      await settle();

      expect(text('.form-error')).toBe('Task not found.');
      expectTaskList(CAPSTONE.id, 'all').flush([]);
      await settle();
    });

    // FE-SCH-09
    it('clears the session and returns to /login on a 401', async () => {
      await startSignedIn();
      await openEdit();

      repeat('monthly');
      await submit();
      expectPut('recurrence').flush(
        { error: 'Token invalid or expired' },
        status(401, 'Unauthorized'),
      );
      await settle();

      expect(router.url).toBe('/login');
      expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
      expect(sessionStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
    });
  });

  // Task Organization: the priority dropdown on the task form.
  describe('Priority', () => {
    // PUT /api/tasks/{taskId} answers with this, not the task (task-crud.controller.ts).
    const UPDATED = { taskId: SCHEDULED.id, message: 'Task updated successfully' };

    /** Opens the custom choice menu and selects its labeled priority. */
    function choosePriority(label: 'High' | 'Medium' | 'Low'): void {
      click('#task-priority');
      const option = all('#task-priority-options .option').find(
        (item) => item.textContent?.trim() === label,
      );
      option!.querySelector<HTMLInputElement>('input')!.click();
      harness.detectChanges();
    }

    function selectedPriority(): string | undefined {
      return el('#task-priority-value')?.textContent?.trim();
    }

    function expectDetailsPut(): TestRequest {
      const req = http.expectOne(`${TASKS_API}/${SCHEDULED.id}`);
      expect(req.request.method).toBe('PUT');
      expect(req.request.headers.get('Authorization')).toBe(`Bearer ${TOKEN}`);
      return req;
    }

    function saveButton(): HTMLButtonElement {
      return el<HTMLButtonElement>('button[type="submit"]');
    }

    // FE-ORG-01
    it('creates a task with the chosen priority and shows it on the task', async () => {
      await startSignedIn();
      await openList();
      await openNewTask();

      // New tasks start at the default level (Medium among the built-in levels).
      expect(selectedPriority()).toBe('Medium');
      type('#task-title', 'Prepare slides');
      choosePriority('High');
      await submit();

      const req = http.expectOne(TASKS_API);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toMatchObject({ title: 'Prepare slides', priority: 'high' });
      expect(req.request.body).not.toHaveProperty('priorityId');
      const created = apiTask({ id: 11, title: 'Prepare slides', priority: 'high' });
      req.flush(created, status(201, 'Created'));
      await followNewTask(created);

      // Priority shows as the task's tint and left accent, named by its tooltip.
      const item = el('app-task-item .item');
      expect(item.querySelector('.visually-hidden')?.textContent?.trim()).toBe('High priority');
      expect(item.getAttribute('data-priority')).toBe('1');
      expect(item.querySelector('.visually-hidden')?.textContent?.trim()).toBe('High priority');
    });

    // FE-ORG-01
    it.each([
      ['high', 'High'],
      ['medium', 'Medium'],
      ['low', 'Low'],
    ] as const)('shows a %s task from the API as %s', async (priority, label) => {
      await startSignedIn();
      await openList([apiTask({ priority })]);

      expect(el('app-task-item .item .visually-hidden').textContent?.trim()).toBe(
        `${label} priority`,
      );
    });

    // FE-ORG-01
    it('saves a changed priority alone with PUT /api/tasks/{id} and keeps it', async () => {
      await startSignedIn();
      await openEdit();

      expect(selectedPriority()).toBe('Low');
      choosePriority('Medium');
      expect(saveButton().disabled).toBe(false);
      await submit();

      const req = expectDetailsPut();
      expect(req.request.body).toEqual({ priority: 'medium' });
      // Nothing about the schedule changed, so no scheduling route is called.
      http.expectNone((r) => r.url.startsWith(`${TASKS_API}/${SCHEDULED.id}/`));
      req.flush(UPDATED);
      await settle();

      // Saved: the popup closes.
      expect(el('[role="dialog"]')).toBeNull();
    });

    // FE-ORG-01
    it('saves the priority before the schedule when both change', async () => {
      await startSignedIn();
      await openEdit();

      choosePriority('High');
      type('#task-scheduled-date', '2026-12-19');
      await submit();

      const details = expectDetailsPut();
      expect(details.request.body).toEqual({ priority: 'high' });
      http.expectNone(`${TASKS_API}/${SCHEDULED.id}/schedule`);
      details.flush(UPDATED);
      await settle();

      const scheduled = http.expectOne(`${TASKS_API}/${SCHEDULED.id}/schedule`);
      expect(scheduled.request.body).toEqual({ scheduledDate: '2026-12-19' });
      scheduled.flush({ ...SCHEDULED, priority: 'high', scheduledDate: '2026-12-19' });
      await settle();

      // Saved: the popup closes.
      expect(el('[role="dialog"]')).toBeNull();
    });

    // FE-ORG-05, FE-ORG-07
    it('shows a 400 and keeps the chosen priority to try again', async () => {
      await startSignedIn();
      await openEdit();

      choosePriority('High');
      await submit();
      // Body from validate-request.middleware.ts for the update route.
      expectDetailsPut().flush(
        {
          error: 'Invalid task update',
          details: [
            { field: 'priority', message: 'Invalid option: expected one of "low"|"medium"|"high"' },
          ],
        },
        status(400, 'Bad Request'),
      );
      await settle();

      expect(text('.form-error')).toBe('Invalid task update');
      expect(el('.form-notice')).toBeNull();
      expect(selectedPriority()).toBe('High');
      // The saved task is unchanged, so the change can be sent again.
      expect(saveButton().disabled).toBe(false);
      http.expectNone((r) => r.url.startsWith(`${TASKS_API}/${SCHEDULED.id}/`));
    });

    // FE-ORG-05, FE-ORG-07
    it('shows "Task not found." on a 404 and reloads the project\'s tasks', async () => {
      await startSignedIn();
      await openEdit();

      choosePriority('Medium');
      await submit();
      expectDetailsPut().flush({ error: 'Task not found' }, status(404, 'Not Found'));
      await settle();

      expect(text('.form-error')).toBe('Task not found.');
      expectTaskList(CAPSTONE.id, 'all').flush([]);
      await settle();
    });

    // FE-ORG-07
    it('clears the session and returns to /login on a 401', async () => {
      await startSignedIn();
      await openEdit();

      choosePriority('High');
      await submit();
      expectDetailsPut().flush({ error: 'Token invalid or expired' }, status(401, 'Unauthorized'));
      await settle();

      expect(router.url).toBe('/login');
      expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
    });

    describe('Labels', () => {
      it('attaches a selected label when creating a task and shows it in the list', async () => {
        await startSignedIn();
        await openList();
        await openNewTask([{ id: 7, name: 'Study', color: '#2563EB' }]);

        type('#task-title', 'Review notes');
        click('section[aria-labelledby="task-labels-heading"] .label-picker-trigger');
        click('section[aria-labelledby="task-labels-heading"] input[type="checkbox"]');
        await submit();
        http.expectOne(TASKS_API).flush(
          apiTask({
            id: 6,
            title: 'Review notes',
            labels: [],
          }),
          status(201, 'Created'),
        );
        await settle();

        const attach = http.expectOne(`${TASKS_API}/6/labels`);
        expect(attach.request.method).toBe('POST');
        expect(attach.request.body).toEqual({ labelIds: [7] });
        attach.flush({ labels: [{ id: 7, name: 'Study', color: '#2563EB' }] });
        const labels = http.expectOne(`${TASKS_API}/6/labels`);
        expect(labels.request.method).toBe('GET');
        labels.flush([{ id: 7, name: 'Study', color: '#2563EB' }]);
        // The list shows the task with the label it now has.
        await followNewTask(
          apiTask({
            id: 6,
            title: 'Review notes',
            labels: [{ id: 7, name: 'Study', color: '#2563EB' }],
          }),
        );

        expect(text('app-task-item .title')).toBe('Review notes');
        expect(text('app-task-item .label')).toBe('Study');
      });
    });
  });
});
