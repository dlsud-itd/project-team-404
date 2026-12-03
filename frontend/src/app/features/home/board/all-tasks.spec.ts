import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { DASHBOARD_PROJECTS, DASHBOARD_TASKS, task } from '../testing/dashboard-fixture';
import { DashboardStore } from '../dashboard.store';
import { DASHBOARD_COLLAPSED_KEY } from '../dashboard-widgets.store';
import { asApiTask } from '../../tasks/shared/testing/api-task';
import { SettingsStore } from '../../settings/state/settings.store';
import { clearSettingsCache, seedSettings } from '../../settings/testing/settings-cache';
import { AllTasks } from './all-tasks';
import { taskMenuItem } from '../../tasks/shared/testing/task-actions-menu';

const TASKS_URL = `${environment.apiBaseUrl}/api/tasks`;
const PROJECTS_URL = `${environment.apiBaseUrl}/api/projects`;
const LABELS_URL = `${environment.apiBaseUrl}/api/labels`;
const SETTINGS_URL = `${environment.apiBaseUrl}/api/settings`;

describe('AllTasks', () => {
  let fixture: ComponentFixture<AllTasks>;
  let store: DashboardStore;
  let http: HttpTestingController;
  let page: HTMLElement;

  const el = <T extends HTMLElement>(selector: string) => page.querySelector(selector) as T | null;
  /** The open task actions menu, which renders in the CDK overlay. */
  const taskMenu = () => document.querySelector<HTMLElement>('app-task-actions-menu');
  /** The edit popup, which also renders in the overlay. */
  const doc = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector);
  const titles = () =>
    [...page.querySelectorAll('.task .title')].map((node) => node.textContent?.trim());
  const heading = () => page.querySelector('h2')?.textContent?.trim();
  const dueInput = () => page.querySelector<HTMLInputElement>('#task-due-date');

  function render(): void {
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
  }

  function type(selector: string, value: string): void {
    const input = el<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    render();
  }

  function submit(): void {
    el<HTMLFormElement>('[role="dialog"] form.card')!.dispatchEvent(new Event('submit'));
    render();
  }

  function flushTaskModalLoads(): void {
    http.match((request) => request.url === LABELS_URL).forEach((request) => request.flush([]));
    http
      .match((request) => request.url === PROJECTS_URL)
      .forEach((request) =>
        request.flush(request.request.params.get('isArchived') === 'true' ? [] : []),
      );
  }

  function compose(): void {
    fixture.componentRef.setInput('composing', true);
    render();
    flushTaskModalLoads();
    render();
  }

  beforeEach(async () => {
    localStorage.removeItem(DASHBOARD_COLLAPSED_KEY);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 9, 30, 9, 0, 0));
    // Room for every fixture task; the limit itself is tested below.
    seedSettings({ dashboardTaskLimit: 50 });

    await TestBed.configureTestingModule({
      imports: [AllTasks],
      providers: [
        DashboardStore,
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
    store = TestBed.inject(DashboardStore);
    store.setData(DASHBOARD_PROJECTS, DASHBOARD_TASKS);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AllTasks);
    page = fixture.nativeElement;
    render();
  });

  afterEach(() => {
    // A new task's form loads the statuses to pick its default; answer any still open.
    http
      .match((r) => r.url.includes('/api/statuses'))
      .forEach((r) => !r.cancelled && r.flush([]));
    http.verify();
    vi.useRealTimers();
    clearSettingsCache();
    localStorage.removeItem(DASHBOARD_COLLAPSED_KEY);
  });

  it('collapses the task list from the header, keeping + New task usable', () => {
    const toggle = () => el<HTMLButtonElement>('.heading-row app-collapse-toggle button')!;
    const body = () => el<HTMLElement>('#all-tasks-body')!;
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    expect(body().hidden).toBe(false);

    toggle().click();
    render();
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(toggle().getAttribute('aria-label')).toBe('Show all tasks');
    expect(body().hidden).toBe(true);
    expect(page.classList).toContain('collapsed');
    expect(el<HTMLButtonElement>('button.new')!.disabled).toBe(false);

    toggle().click();
    render();
    expect(body().hidden).toBe(false);
    expect(page.classList).not.toContain('collapsed');
  });

  it('shows at most the saved number of tasks, with View all linking to the full list', () => {
    expect(el('.view-all')).toBeNull();
    expect(el('ul.list')?.getAttribute('tabindex')).toBe('0');

    TestBed.inject(SettingsStore).save({ dashboardTaskLimit: 3 }).subscribe();
    http.expectOne(SETTINGS_URL).flush({
      dashboardTaskLimit: 3,
      dashboardProjectLimit: 5,
      fontSize: 'medium',
      fontFamily: 'system',
      updatedAt: '2026-10-30T01:00:00.000Z',
    });
    render();

    expect(titles()).toEqual(['Submit lab report', 'Study for quiz', 'Prepare sprint demo']);
    const viewAll = el<HTMLAnchorElement>('a.view-all')!;
    expect(viewAll.textContent?.trim()).toBe('View all (9)');
    expect(viewAll.getAttribute('href')).toBe('/home?tab=tasks');
    expect(viewAll.getAttribute('aria-label')).toBe('View all 9 tasks');

    // The count follows the filter.
    store.filter.set({ projectId: 3 });
    render();
    expect(titles()).toHaveLength(3);
    expect(el('a.view-all')).toBeNull();
  });

  it('lists live tasks with project, priority and due date', () => {
    expect(titles()).toHaveLength(9);
    expect(titles().at(-1)).toBe('Gym session');
    const first = el('.task')!;
    expect(first.querySelector('.project')?.textContent?.trim()).toBe('School');
    expect(first.querySelector('.priority')?.textContent?.trim()).toBe('High');
    expect(first.querySelector<HTMLElement>('.priority-dot')?.style.background).toBe(
      'rgb(216, 74, 74)',
    );
    expect(first.getAttribute('title')).toBe('Priority: High');
    expect(first.classList).not.toContain('priority-tint');
    expect(first.style.getPropertyValue('--priority-bg')).toBe('');
    expect(
      first
        .querySelector<HTMLInputElement>('.task-checkbox')
        ?.style.getPropertyValue('--priority-accent'),
    ).toBe('#D84A4A');
    expect(first.querySelector('.due')?.classList).toContain('overdue');
  });

  it('renders the last task menu outside the scrollable list', () => {
    const lastTask = page.querySelector<HTMLElement>('.task:last-child')!;
    lastTask.querySelector<HTMLButtonElement>('.task-more')!.click();
    render();

    expect(taskMenu()).not.toBeNull();
    expect(taskMenu()?.closest('.list')).toBeNull();
  });

  it('shows the task dialog only while composing, with today as the default due date', () => {
    expect(el('[role="dialog"]')).toBeNull();
    compose();

    expect(dueInput()?.dataset['dateValue']).toBe('2026-10-30');
    expect(el('#task-priority-value')?.textContent?.trim()).toBe('Medium');
  });

  it('opens the task dialog from the All Tasks action', () => {
    el<HTMLButtonElement>('button.new')!.click();
    render();
    flushTaskModalLoads();
    render();

    expect(el('[role="dialog"]')).toBeTruthy();
    expect(dueInput()?.dataset['dateValue']).toBe('2026-10-30');
  });

  it.each([
    ['empty', ''],
    ['only spaces', '   '],
    ['over 200 characters', 'x'.repeat(201)],
  ])('rejects a title that is %s', (_, title) => {
    compose();
    type('#task-title', title);
    submit();

    expect(store.tasks()).toHaveLength(9);
    expect(el('#task-title')!.getAttribute('aria-invalid')).toBe('true');
    http.expectNone(TASKS_URL);
  });

  it('creates a task through the API and adds the response to the dashboard', () => {
    compose();
    type('#task-title', '  Write essay  ');
    submit();

    const request = http.expectOne(TASKS_URL);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toMatchObject({
      priority: 'medium',
      title: 'Write essay',
      description: null,
      dueDate: '2026-10-30',
      recurrence: 'none',
      recurrenceDays: [],
      recurrenceEndDate: null,
    });
    request.flush(asApiTask(task(10, 'Write essay', 4, 2, '2026-10-30')));
    render();

    expect(store.tasks().at(-1)).toMatchObject({
      title: 'Write essay',
      projectId: 4,
      priorityId: 2,
      due: '2026-10-30',
    });
    expect(el('[role="dialog"]')).toBeNull();
  });

  it('completes tasks through the API, and offers Archive but no Delete', () => {
    const labReport = [...page.querySelectorAll<HTMLElement>('.task')].find((item) =>
      item.textContent?.includes('Submit lab report'),
    )!;
    labReport.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click();
    render();

    const update = http.expectOne(`${TASKS_URL}/1`);
    expect(update.request.method).toBe('PUT');
    expect(update.request.body).toMatchObject({ isDone: true, doneAt: expect.any(String) });
    update.flush({ taskId: 1, message: 'Task updated successfully' });
    render();
    expect(store.tasks().find((item) => item.title === 'Submit lab report')?.done).toBe(true);

    labReport
      .querySelector<HTMLButtonElement>('button[aria-label="Actions for Submit lab report"]')!
      .click();
    render();
    const menu = taskMenu()!;
    expect(menu.textContent).toContain('Archive');
    expect(menu.textContent).not.toContain('Delete');
  });

  it('opens the edit dialog from the task context menu', async () => {
    const listedTask = store.tasks()[0];
    const row = [...page.querySelectorAll<HTMLElement>('.task')].find((item) =>
      item.textContent?.includes(listedTask.title),
    )!;

    row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    render();
    expect(taskMenu()).toBeTruthy();
    taskMenuItem('Edit')!.click();
    render();

    expect(doc('[role="dialog"] #new-task-title')?.textContent?.trim()).toBe('Edit task');
    http.expectOne(`${PROJECTS_URL}?isArchived=false`).flush([]);
    http.expectOne(`${PROJECTS_URL}?isArchived=true`).flush([]);
    const taskToEdit = task(
      listedTask.id,
      listedTask.title,
      listedTask.projectId ?? 4,
      listedTask.priorityId,
      listedTask.due,
      listedTask.done,
    );
    http.expectOne(`${TASKS_URL}/${listedTask.id}`).flush(asApiTask(taskToEdit));
    render();
    // The labels field loads its list once the edit form shows.
    http.expectOne(LABELS_URL).flush([]);
    render();
    const titleInput = doc<HTMLInputElement>('[role="dialog"] #task-title')!;
    expect(titleInput.value).toBe(listedTask.title);

    const updatedTitle = `Updated ${listedTask.title}`;
    titleInput.value = updatedTitle;
    titleInput.dispatchEvent(new Event('input'));
    doc<HTMLFormElement>('[role="dialog"] form')!.dispatchEvent(new Event('submit'));
    render();
    const update = http.expectOne(
      (request) => request.method === 'PUT' && request.url === `${TASKS_URL}/${listedTask.id}`,
    );
    expect(update.request.body).toEqual({ title: updatedTitle });
    update.flush({ taskId: listedTask.id, message: 'Task updated successfully' });
    render();
    // After an edit the dashboard fetches the task again.
    http
      .expectOne(
        (request) => request.method === 'GET' && request.url === `${TASKS_URL}/${listedTask.id}`,
      )
      .flush(asApiTask({ ...taskToEdit, title: updatedTitle }));
    render();

    expect(titles()).toContain(updatedTitle);
    // The popup is torn down a tick after it closes.
    await Promise.resolve();
    expect(doc('[role="dialog"]')).toBeNull();
  });

  it('says so when no task matches the filter', () => {
    store.filter.set({ projectId: 999 });
    render();

    expect(el('.empty')?.textContent?.trim()).toBe('No tasks match. Add one with “+ New Task”.');
  });

  it('names the day in the heading and starts a task on that day', () => {
    expect(heading()).toBe('All Tasks');
    store.filter.set({ due: '2026-11-02' });
    fixture.componentInstance.composing.set(true);
    render();
    flushTaskModalLoads();
    render();

    expect(heading()).toBe('Due Nov 2');
    expect(dueInput()?.dataset['dateValue']).toBe('2026-11-02');
  });

  it('starts a new task today when no day is picked', () => {
    fixture.componentInstance.composing.set(true);
    render();
    flushTaskModalLoads();
    render();

    expect(dueInput()?.dataset['dateValue']).toBe('2026-10-30');
  });
});
