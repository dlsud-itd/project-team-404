import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { vi } from 'vitest';
import { environment } from '../../../../../environments/environment';
import { SessionService } from '../../../auth/session/session.service';
import type { ApiProject, Project } from '../../../projects/shared/types/project.types';
import { TasksStore } from '../../shared/state/tasks.store';
import { asApiTask } from '../../shared/testing/api-task';
import type { Task } from '../../shared/types/task.types';
import { DatePicker } from '../../task-scheduling/components/date-picker/date-picker';
import { TaskForm } from './task-form';

@Component({ template: '' })
class Blank {}

const URL = `${environment.apiBaseUrl}/api/tasks`;
const LIST_QUERY = 'status=all&pageSize=100';
const PROJECTS_URL = `${environment.apiBaseUrl}/api/projects`;
const LABELS_URL = `${environment.apiBaseUrl}/api/labels`;
const STATUSES_URL = `${environment.apiBaseUrl}/api/statuses`;

/** Projects as the API sends them: `id` instead of `projectId`. */
const asApi = ({ projectId, ...rest }: Project): ApiProject => ({ id: projectId, ...rest });

const project = (projectId: number, name: string, isInbox = false): Project => ({
  projectId,
  name,
  description: null,
  color: null,
  isInbox,
  isFavorite: false,
  isArchived: false,
  sortOrder: projectId,
});
const PROJECTS = [project(1, 'Inbox', true), project(10, 'Capstone'), project(11, 'Gym')];

const STUDY: Task = {
  taskId: 1,
  projectId: 10,
  createdAt: '2026-10-02T18:00:00.000Z',
  updatedAt: '2026-10-02T19:45:00.000Z',
  priorityId: 2,
  title: 'Study ILT Module 4',
  description: 'Read all lessons',
  scheduledDate: null,
  dueDate: '2026-10-02',
  recurrence: 'none',
  recurrenceDays: [],
  recurrenceInterval: 1,
  recurrenceEndDate: null,
  completedAt: null,
  sortOrder: 0,
  isRecurring: false,
  isArchived: false,
  labels: [],
};
const TASK_REPLY = asApiTask(STUDY);

describe('TaskForm', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;
  let router: Router;

  const page = () => harness.routeNativeElement as HTMLElement;
  const el = <T extends HTMLElement>(selector: string) => page().querySelector(selector) as T;
  const text = (selector: string) => el(selector)?.textContent?.trim() ?? '';
  const messageFor = (id: string) => text(`#${id}-status`);
  const saveButton = () => el<HTMLButtonElement>('button[type="submit"]');
  const datePicker = (id: string) =>
    harness.fixture.debugElement
      .queryAll(By.directive(DatePicker))
      .map((debugElement) => debugElement.componentInstance as DatePicker)
      .find((picker) => picker.fieldId() === id)!;
  const datePickerHost = (id: string) =>
    el<HTMLInputElement>(`#${id}`).closest('app-date-picker') as HTMLElement;
  const value = (id: string) => {
    const field = el<HTMLInputElement | HTMLSelectElement>(`#${id}`);
    if (!field) return '';
    return field instanceof HTMLInputElement
      ? (field.getAttribute('data-date-value') ?? field.value)
      : field.value;
  };
  const selected = (id: string) => {
    const field = el<HTMLElement>(`#${id}`);
    if (field instanceof HTMLSelectElement) {
      return field.options[field.selectedIndex]?.textContent?.trim();
    }
    return text(`#${id}-value`);
  };

  function setDate(id: string, value: string): void {
    const host = datePickerHost(id);
    if (!value) {
      const clear = host.querySelector<HTMLButtonElement>('.clear');
      if (clear) clear.click();
      else datePicker(id).control()?.setValue('');
    } else {
      host.querySelector<HTMLInputElement>('input')!.click();
      harness.detectChanges();
      let visibleMonth =
        host.querySelector<HTMLButtonElement>('.day:not(.outside)')?.dataset['date']?.slice(0, 7) ??
        '';
      let attempts = 0;
      while (visibleMonth && visibleMonth !== value.slice(0, 7) && attempts < 24) {
        const direction = value.slice(0, 7) < visibleMonth ? 'Previous' : 'Next';
        host.querySelector<HTMLButtonElement>(`[aria-label="${direction} month"]`)!.click();
        harness.detectChanges();
        visibleMonth =
          host
            .querySelector<HTMLButtonElement>('.day:not(.outside)')
            ?.dataset['date']?.slice(0, 7) ?? '';
        attempts++;
      }
      const day = host.querySelector<HTMLButtonElement>(`[data-date="${value}"]`);
      if (day && !day.disabled) day.click();
    }
    harness.detectChanges();
  }

  function isCalendarDayDisabled(id: string, date: string): boolean {
    const host = datePickerHost(id);
    host.querySelector<HTMLInputElement>('input')!.click();
    harness.detectChanges();
    return host.querySelector<HTMLButtonElement>(`[data-date="${date}"]`)?.disabled ?? true;
  }

  /** A one-off task's dates wait behind "Add start date" and "Add due date". */
  function showDate(id: string): void {
    const label = id === 'task-scheduled-date' ? 'Add start date' : 'Add due date';
    const add = [...page().querySelectorAll<HTMLButtonElement>('.add-date')].find(
      (button) => button.textContent?.trim() === label,
    );
    add?.click();
    harness.detectChanges();
  }

  function type(id: string, input: string): void {
    if (/^task-(scheduled|due)-date$/.test(id) && !page().querySelector(`#${id}`)) showDate(id);
    const field = el<HTMLInputElement | HTMLTextAreaElement>(`#${id}`);
    if (field instanceof HTMLInputElement && field.closest('app-date-picker')) {
      setDate(id, input);
      return;
    }
    field.value = input;
    field.dispatchEvent(new Event('input'));
    field.dispatchEvent(new Event('blur'));
    harness.detectChanges();
  }

  const dayNames = () =>
    [...page().querySelectorAll('.day')].map((d) => d.textContent?.trim() ?? '');
  const checkedDays = () =>
    [...page().querySelectorAll('.day')]
      .filter((d) => d.querySelector('input')!.checked)
      .map((d) => d.textContent?.trim() ?? '');
  const endsLabels = () =>
    [...page().querySelectorAll('.end')].map((l) => l.textContent?.trim() ?? '');
  const endsRadio = (label: string) =>
    [...page().querySelectorAll('.end')]
      .find((l) => l.textContent?.trim() === label)!
      .querySelector('input')!;

  function toggleDay(name: string): void {
    el<HTMLInputElement>(`.day input[aria-label="${name}"]`).click();
    harness.detectChanges();
  }

  function repeat(label: string): void {
    const option = [...page().querySelectorAll('.option')].find(
      (o) => o.textContent?.trim() === label,
    );
    option!.querySelector('input')!.click();
    harness.detectChanges();
  }

  function choose(id: string, label: string): void {
    const field = el<HTMLElement>(`#${id}`);
    if (field instanceof HTMLSelectElement) {
      const option = [...field.options].find((o) => o.textContent?.trim() === label);
      field.value = option!.value;
      field.dispatchEvent(new Event('change'));
    } else {
      field.click();
      harness.detectChanges();
      const option = [...page().querySelectorAll<HTMLLabelElement>(`#${id}-options .option`)].find(
        (candidate) => candidate.textContent?.trim() === label,
      );
      option!.querySelector('input')!.click();
    }
    harness.detectChanges();
  }

  function submit(): void {
    el<HTMLFormElement>('form').dispatchEvent(new Event('submit'));
    harness.detectChanges();
  }

  function confirmResetWarning(currentStreak = 2): void {
    const requests = http.match((req) => req.url.endsWith('/streak'));
    for (const request of requests) {
      request.flush({
        taskId: 1,
        currentStreak,
        longestStreak: currentStreak,
        lastCompletedOn: null,
        nextOccurrenceOn: null,
        timezone: 'Asia/Manila',
      });
    }
    harness.detectChanges();
    expect(text('app-confirm-dialog')).toContain(`current streak of ${currentStreak} weeks`);
    const confirm = [
      ...page().querySelectorAll<HTMLButtonElement>('app-confirm-dialog button'),
    ].find((button) => button.textContent?.trim() === 'Reset and save');
    confirm!.click();
    harness.detectChanges();
  }

  function fail(url: string, status: number, error: string | null = null): void {
    http.expectOne(url).flush(error ? { error } : null, { status, statusText: 'Error' });
    harness.detectChanges();
  }

  /** The labels field loads its list once the form shows, so an edit form asks only after the task. */
  function flushProjects(labels = true): void {
    http.expectOne(`${PROJECTS_URL}?isArchived=false`).flush(PROJECTS.map(asApi));
    http.expectOne(`${PROJECTS_URL}?isArchived=true`).flush([]);
    if (labels) http.expectOne(LABELS_URL).flush([]);
    harness.detectChanges();
  }

  function flushLabels(): void {
    http.expectOne(LABELS_URL).flush([]);
    harness.detectChanges();
  }

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 8, 30, 12));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            // Componentless like the real route, so children inherit :projectId.
            path: 'projects/:projectId/tasks',
            children: [
              { path: '', component: Blank },
              { path: 'new', component: TaskForm, data: { mode: 'create' } },
              { path: ':taskId/edit', component: TaskForm, data: { mode: 'edit' } },
            ],
          },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: SessionService, useValue: { currentUser: () => ({ timezone: 'Asia/Manila' }) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    // Repeating tasks also load their streak; streak-detail.spec.ts covers that view.
    http.match((req) => req.url.endsWith('/streak'));
    // A new task's form loads the statuses to pick its default; answer any still open.
    http.match((r) => r.url.includes('/api/statuses')).forEach((r) => !r.cancelled && r.flush([]));
    http.verify();
    vi.useRealTimers();
  });

  describe('create mode from a day on the timeline', () => {
    beforeEach(async () => {
      TestBed.inject(TasksStore).creating.set({ projectId: 10, scheduledDate: '2026-11-25' });
      await harness.navigateByUrl('/projects/10/tasks/new');
      flushProjects();
    });

    it('starts on the day that was clicked', () => {
      expect(value('task-scheduled-date')).toBe('2026-11-25');
      expect(value('task-due-date')).toBe('');
    });
  });

  describe('create mode', () => {
    let closed: number;
    let created: Task[];

    /** Create mode only runs inside the popup, which sets TasksStore.creating first. */
    async function openPopup(): Promise<void> {
      TestBed.inject(TasksStore).creating.set({ projectId: 10 });
      await harness.navigateByUrl('/projects/10/tasks/new');
      const form = harness.routeDebugElement!.componentInstance as TaskForm;
      closed = 0;
      created = [];
      form.closed.subscribe(() => closed++);
      form.created.subscribe((task) => created.push(task));
    }

    beforeEach(async () => {
      await openPopup();
      flushProjects();
    });

    it('shows labelled fields, with the default priority and this project picked', () => {
      expect(text('#new-task-title')).toBe('New task');
      for (const id of ['task-title', 'task-description', 'task-priority', 'task-project']) {
        expect(el(`#${id}`)).toBeTruthy();
        expect(el(`label[for="${id}"]`)).toBeTruthy();
      }
      expect(text('.schedule h2')).toBe('Dates');
      // Both dates are optional: each waits behind an "Add" button, start first.
      expect(el('#task-scheduled-date')).toBeNull();
      expect(el('#task-due-date')).toBeNull();
      expect([...page().querySelectorAll('.add-date')].map((b) => b.textContent?.trim())).toEqual([
        'Add start date',
        'Add due date',
      ]);
      showDate('task-scheduled-date');
      showDate('task-due-date');
      expect(text('label[for="task-scheduled-date"]')).toContain('Start date');
      expect(text('label[for="task-due-date"]')).toContain('Due date');
      expect(isCalendarDayDisabled('task-scheduled-date', '2026-09-29')).toBe(true);
      expect(isCalendarDayDisabled('task-due-date', '2026-09-29')).toBe(true);
      expect(text('legend')).toBe('Repeat');
      expect(selected('task-priority')).toBe('Medium');
      expect(selected('task-project')).toBe('Capstone');
      choose('task-project', 'Capstone');
      expect(page().querySelectorAll('#task-project-options input[type="radio"]')).toHaveLength(3);
      expect(saveButton().textContent).toContain('Add task');
    });

    it("starts a new task in the Todo category's default status, not its first", () => {
      const status = (id: number, name: string, isDefault: boolean) => ({
        id,
        name,
        color: null,
        category: 'todo',
        isDefault,
        sortOrder: id,
        taskCount: 0,
        isArchived: false,
        archivedAt: null,
      });
      http
        .expectOne(`${STATUSES_URL}?isArchived=false`)
        .flush([status(1, 'Ready', false), status(2, 'Not Started', true)]);
      harness.detectChanges();

      expect(el<HTMLButtonElement>('#task-status').textContent).toContain('Not Started');
    });

    it('groups configured task statuses by workflow category', () => {
      el<HTMLButtonElement>('#task-status').click();
      harness.detectChanges();

      http.expectOne(`${STATUSES_URL}?isArchived=false`).flush([
        {
          id: 1,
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
          id: 2,
          name: 'Doing',
          color: null,
          category: 'in_progress',
          isDefault: true,
          sortOrder: 1,
          taskCount: 0,
          isArchived: false,
          archivedAt: null,
        },
        {
          id: 3,
          name: 'Done',
          color: null,
          category: 'complete',
          isDefault: true,
          sortOrder: 2,
          taskCount: 0,
          isArchived: false,
          archivedAt: null,
        },
      ]);
      harness.detectChanges();

      expect(
        [...page().querySelectorAll('#task-status-options fieldset legend')].map((legend) =>
          legend.textContent?.trim(),
        ),
      ).toEqual(['Todo', 'In progress', 'Complete']);
      expect(page().querySelector('#task-status-options')?.textContent).toContain('Doing');
      // Every status is offered, with no "Use default status" choice.
      expect(page().querySelector('#task-status-options')?.textContent).not.toContain(
        'Use default status',
      );
      // A new task starts in the Todo category's default status.
      expect(el<HTMLButtonElement>('#task-status').textContent).toContain('Not started');
    });

    it('creates, searches, selects, and removes labels from the task form', () => {
      el<HTMLButtonElement>('.label-picker-trigger').click();
      harness.detectChanges();

      let search = el<HTMLInputElement>('#task-label-search');
      search.value = '  Planning  ';
      search.dispatchEvent(new Event('input'));
      harness.detectChanges();

      el<HTMLButtonElement>('.create-label').click();
      const request = http.expectOne(LABELS_URL);
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toEqual({ name: 'Planning', color: null });
      request.flush({ id: 31, name: 'Planning', color: null });
      harness.detectChanges();

      expect(text('.selected-label')).toContain('Planning');
      expect(el<HTMLInputElement>('.label-option input').checked).toBe(true);

      el<HTMLButtonElement>('[aria-label="Remove label Planning"]').click();
      harness.detectChanges();
      expect(page().querySelector('.selected-label')).toBeNull();

      el<HTMLButtonElement>('.label-picker-trigger').click();
      harness.detectChanges();
      search = el<HTMLInputElement>('#task-label-search');
      search.value = 'planning';
      search.dispatchEvent(new Event('input'));
      harness.detectChanges();
      expect(page().querySelectorAll('.label-option')).toHaveLength(1);
      expect(page().querySelector('.create-label')).toBeNull();

      el<HTMLInputElement>('.label-option input').click();
      harness.detectChanges();
      expect(text('.selected-label')).toContain('Planning');
    });

    it('requires a title and makes no request when submitted empty', () => {
      submit();

      expect(messageFor('task-title')).toBe('Task title is required.');
      http.expectNone(URL);
    });

    it('keeps dates before today unavailable when creating a task', () => {
      type('task-title', 'Past task');
      type('task-scheduled-date', '2026-09-29');

      expect(isCalendarDayDisabled('task-scheduled-date', '2026-09-29')).toBe(true);
      // The past day is refused, so the optional start date stays empty.
      expect(value('task-scheduled-date')).toBe('');
      expect(saveButton().disabled).toBe(false);
      http.expectNone(URL);
    });

    it('shows a length error while typing and blocks the submit', () => {
      type('task-title', 'a'.repeat(201));

      expect(messageFor('task-title')).toBe('Use 200 characters or fewer.');
      expect(text('.count')).toBe('201/200');

      submit();
      http.expectNone(URL);
    });

    it('sends a trimmed title with no dates and empty optional fields as null', () => {
      expect(el('#task-scheduled-date')).toBeNull();
      expect(el('#task-due-date')).toBeNull();

      type('task-title', '  Study ILT Module 4  ');
      submit();

      const req = http.expectOne(URL);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({
        projectId: 10,
        priority: 'medium',
        title: 'Study ILT Module 4',
        description: null,
        scheduledDate: null,
        dueDate: null,
        recurrence: 'none',
        recurrenceDays: [],
        recurrenceInterval: 1,
        recurrenceEndDate: null,
      });
      req.flush(TASK_REPLY);
    });

    it('requires a start date for a repeating task and blocks submit when cleared', () => {
      type('task-title', 'Study ILT Module 4');
      repeat('Weekly');
      expect(text('label[for="task-scheduled-date"]')).toContain('Starts');
      expect(value('task-scheduled-date')).toBe('2026-09-30');
      type('task-scheduled-date', '');

      expect(messageFor('task-scheduled-date')).toBe('A repeating task needs a start date.');
      expect(saveButton().disabled).toBe(true);
      submit();
      http.expectNone(URL);
    });

    it('sends every field the user filled in', () => {
      type('task-title', 'Gym session');
      type('task-description', 'Leg day');
      choose('task-priority', 'High');
      choose('task-project', 'Gym');
      type('task-scheduled-date', '2026-10-01');
      type('task-due-date', '2026-10-02');
      repeat('Weekly');
      expect(text('label[for="task-scheduled-date"]')).toContain('Starts');
      submit();

      expect(http.expectOne(URL).request.body).toEqual({
        projectId: 11,
        priority: 'high',
        title: 'Gym session',
        description: 'Leg day',
        scheduledDate: '2026-10-01',
        dueDate: null,
        recurrence: 'weekly',
        // Oct 1, 2026 is a Thursday: a weekly repeat starts on the selected start date.
        recurrenceDays: [4],
        recurrenceInterval: 1,
        recurrenceEndDate: null,
      });
    });

    it('repeats weekly on the days the user ticks, Sunday to Saturday', () => {
      type('task-title', 'Gym');
      type('task-scheduled-date', '2026-10-02');
      repeat('Weekly');

      expect(el('#task-due-date')).toBeNull();
      expect(dayNames()).toEqual(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
      expect(checkedDays()).toEqual(['Fri']);

      toggleDay('Monday');
      toggleDay('Wednesday');
      toggleDay('Friday');
      expect(checkedDays()).toEqual(['Mon', 'Wed']);
      expect(text('.summary')).toBe('Repeats every week on Mon and Wed');
      submit();

      expect(http.expectOne(URL).request.body).toMatchObject({
        recurrence: 'weekly',
        recurrenceDays: [1, 3],
        recurrenceEndDate: null,
      });
    });

    it('shows the weekdays only for a weekly repeat, and drops them for another', () => {
      type('task-title', 'Gym');
      type('task-due-date', '2026-10-02');
      expect(dayNames()).toEqual([]);

      repeat('Weekly');
      toggleDay('Tuesday');
      repeat('Daily');
      expect(dayNames()).toEqual([]);
      submit();

      expect(http.expectOne(URL).request.body).toMatchObject({
        recurrence: 'daily',
        recurrenceDays: [],
      });
    });

    it('repeats monthly on multiple selected dates', () => {
      type('task-title', 'Monthly report');
      const start = new Date();
      start.setMonth(start.getMonth() + 1, 12);
      const startDate = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;
      type('task-scheduled-date', startDate);
      repeat('Monthly');
      expect(el('#task-due-date')).toBeNull();
      expect(value('task-recurrence-month-day-15')).toBe('15');
      choose('task-recurrence-interval', 'other month');

      el<HTMLButtonElement>('.add-month-day').click();
      harness.detectChanges();

      expect(text('.summary')).toBe(
        'Repeats every other month on the 1st day of the month and the 15th day of the month',
      );
      submit();

      expect(http.expectOne(URL).request.body).toMatchObject({
        scheduledDate: startDate,
        dueDate: null,
        recurrence: 'monthly',
        recurrenceDays: [1, 15],
        recurrenceInterval: 2,
      });
    });

    it('requires a custom month interval between two and eleven', () => {
      type('task-title', 'Custom monthly task');
      repeat('Monthly');
      choose('task-recurrence-interval', 'X months');

      expect(value('task-recurrence-custom-interval')).toBe('3');
      type('task-recurrence-custom-interval', '12');
      expect(messageFor('task-recurrence-interval')).toBe('Enter a whole number between 2 and 11.');
      expect(saveButton().disabled).toBe(true);

      type('task-recurrence-custom-interval', '11');
      expect(messageFor('task-recurrence-interval')).toBe('');
      expect(saveButton().disabled).toBe(false);
      submit();

      expect(http.expectOne(URL).request.body).toMatchObject({
        recurrence: 'monthly',
        recurrenceInterval: 11,
      });
    });

    it('needs at least one day for a weekly repeat', () => {
      type('task-title', 'Gym');
      type('task-scheduled-date', '2026-10-02');
      repeat('Weekly');
      toggleDay('Friday');

      expect(messageFor('task-recurrence-days')).toBe('Pick at least one day.');
      submit();
      http.expectNone(URL);
    });

    it('offers Never and Date under Ends, and never ends by default', () => {
      type('task-title', 'Gym');
      type('task-due-date', '2026-10-02');
      expect(endsLabels()).toEqual([]);

      repeat('Weekly');
      expect(endsLabels()).toEqual(['Never', 'Date']);
      expect(endsRadio('Never').checked).toBe(true);
      expect(el('#task-recurrence-end-date')).toBeNull();
      submit();

      expect(http.expectOne(URL).request.body).toMatchObject({ recurrenceEndDate: null });
    });

    it('ends on the chosen date', () => {
      type('task-title', 'Gym');
      type('task-scheduled-date', '2026-10-02');
      repeat('Weekly');
      endsRadio('Date').click();
      harness.detectChanges();

      expect(isCalendarDayDisabled('task-recurrence-end-date', '2026-10-01')).toBe(true);
      type('task-recurrence-end-date', '2026-12-18');
      expect(text('.summary')).toMatch(/^Repeats every week on Fri, until Dec 18(, 2026)?$/);
      submit();

      expect(http.expectOne(URL).request.body).toMatchObject({
        recurrence: 'weekly',
        recurrenceDays: [5],
        recurrenceEndDate: '2026-12-18',
      });
    });

    it("needs a repeat-until date once Date is chosen, no earlier than the task's end date", () => {
      type('task-title', 'Gym');
      type('task-scheduled-date', '2026-10-02');
      repeat('Daily');
      endsRadio('Date').click();
      harness.detectChanges();

      expect(messageFor('task-recurrence-end-date')).toBe('');
      submit();
      http.expectNone(URL);
      expect(messageFor('task-recurrence-end-date')).toBe(
        'Pick the date the task stops repeating.',
      );

      type('task-recurrence-end-date', '2026-10-01');
      expect(isCalendarDayDisabled('task-recurrence-end-date', '2026-10-01')).toBe(true);
      expect(value('task-recurrence-end-date')).toBe('');
      expect(messageFor('task-recurrence-end-date')).toBe(
        'Pick the date the task stops repeating.',
      );
      submit();
      http.expectNone(URL);
    });

    it('reports the new task, without leaving the page', async () => {
      type('task-title', 'Gym session');
      choose('task-project', 'Gym');
      submit();
      http.expectOne(URL).flush({ ...TASK_REPLY, id: 5, projectId: 11 });
      await harness.fixture.whenStable();

      expect(created.map((task) => task.taskId)).toEqual([5]);
      expect(router.url).toBe('/projects/10/tasks/new');
    });

    it('hides the due date and allows a repeating task without one', () => {
      type('task-title', 'Study');
      repeat('Daily');

      expect(el('#task-due-date')).toBeNull();
      submit();
      expect(http.expectOne(URL).request.body).toMatchObject({
        dueDate: null,
        recurrence: 'daily',
      });
    });

    it('allows a one-day task that starts and ends on the same date', () => {
      type('task-title', 'Study');
      type('task-scheduled-date', '2026-10-05');
      type('task-due-date', '2026-10-05');

      expect(messageFor('task-due-date')).toBe('');
      submit();
      http.expectOne(URL).flush(TASK_REPLY);
    });

    it('does not allow an end date before the start date', () => {
      type('task-title', 'Study');
      type('task-scheduled-date', '2026-10-05');
      type('task-due-date', '2026-10-01');

      expect(isCalendarDayDisabled('task-due-date', '2026-10-01')).toBe(true);
      expect(value('task-due-date')).toBe('');
      http.expectNone(URL);
    });

    it('disables the button while saving and ignores a second submit', () => {
      type('task-title', 'Study');
      submit();
      submit();

      expect(saveButton().disabled).toBe(true);
      expect(saveButton().textContent).toContain('Adding…');
      http.expectOne(URL).flush(TASK_REPLY);
    });

    it('shows a 400 on the field it names and keeps the input', () => {
      type('task-title', 'Study');
      type('task-due-date', '2026-10-02');
      submit();
      fail(URL, 400, 'End date cannot be before the start date');

      expect(messageFor('task-due-date')).toBe('End date cannot be before the start date');
      expect(value('task-title')).toBe('Study');
      expect(saveButton().disabled).toBe(false);

      type('task-due-date', '2026-10-03');
      expect(messageFor('task-due-date')).toBe('');
    });

    it('shows a recurrence error on the recurrence field', () => {
      type('task-title', 'Study');
      submit();
      fail(URL, 400, 'Invalid recurrence rule');

      expect(messageFor('task-recurrence')).toBe('Invalid recurrence rule');

      type('task-due-date', '2026-10-02');
      repeat('Daily');
      expect(messageFor('task-recurrence')).toBe('');
    });

    it('shows a missing target project on the project field', () => {
      type('task-title', 'Study');
      submit();
      fail(URL, 404, 'Project not found');

      expect(messageFor('task-project')).toBe('Project not found.');
    });

    it('shows a generic error on a server failure so the user can retry', () => {
      type('task-title', 'Study');
      submit();
      fail(URL, 500);

      expect(text('.form-error')).toBe('Something went wrong. Please try again.');

      submit();
      http.expectOne(URL).flush(TASK_REPLY);
    });

    it('closes with Escape without saving, and only once', async () => {
      type('task-title', 'Study');
      el('form').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await harness.fixture.whenStable();

      expect(closed).toBe(1);
      http.expectNone(URL);
    });
  });

  describe('create mode without a project', () => {
    beforeEach(async () => {
      TestBed.inject(TasksStore).creating.set({ projectId: null });
      await harness.navigateByUrl('/projects/10/tasks/new');
    });

    it('picks the Inbox once the projects load', () => {
      flushProjects();

      expect(selected('task-project')).toBe('Inbox');
    });

    it('lets the server use the Inbox when the projects could not load', () => {
      http
        .expectOne(`${PROJECTS_URL}?isArchived=false`)
        .flush(null, { status: 500, statusText: 'Error' });
      expect(http.expectOne(`${PROJECTS_URL}?isArchived=true`).cancelled).toBe(true);
      http.expectOne(LABELS_URL).flush([]);
      harness.detectChanges();
      type('task-title', 'Study');
      submit();

      const req = http.expectOne(URL);
      expect(req.request.body.projectId).toBeUndefined();
      req.flush(TASK_REPLY);
    });
  });

  it('treats a non-numeric project id as not found without a request', async () => {
    await harness.navigateByUrl('/projects/abc/tasks/new');

    expect(text('.message p')).toBe('Project not found.');
    expect(el('form')).toBeNull();
  });

  describe('edit mode', () => {
    async function open(task: Task = STUDY): Promise<void> {
      await harness.navigateByUrl(`/projects/10/tasks/${task.taskId}/edit`);
      flushProjects(false);
      expect(text('[role="status"]')).toBe('Loading task…');
      http.expectOne(`${URL}/${task.taskId}`).flush(asApiTask(task));
      harness.detectChanges();
      flushLabels();
    }

    it('fills the form with the current values', async () => {
      await open();

      expect(text('h1')).toBe('Edit task');
      expect(
        [...page().querySelectorAll('app-created-updated-timestamps time')].map((time) =>
          time.getAttribute('datetime'),
        ),
      ).toEqual([STUDY.createdAt, STUDY.updatedAt]);
      expect(value('task-title')).toBe('Study ILT Module 4');
      expect(el<HTMLTextAreaElement>('#task-description').value).toBe('Read all lessons');
      expect(selected('task-priority')).toBe('Medium');
      expect(selected('task-project')).toBe('Capstone');
      // No start date: only the due date shows, with the link to add one.
      expect(el('#task-scheduled-date')).toBeNull();
      expect(value('task-due-date')).toBe('2026-10-02');
    });

    it('shows the start and end dates of a task that spans several days', async () => {
      await open({ ...STUDY, scheduledDate: '2026-09-28' });

      expect(value('task-scheduled-date')).toBe('2026-09-28');
      expect(value('task-due-date')).toBe('2026-10-02');
      expect(saveButton().disabled).toBe(true);
    });

    it('keeps dates before today unavailable when editing the start date', async () => {
      await open();
      type('task-scheduled-date', '2026-09-28');

      expect(isCalendarDayDisabled('task-scheduled-date', '2026-09-28')).toBe(true);
      expect(value('task-scheduled-date')).toBe('');
      http.expectNone(`${URL}/1`);
    });

    it('shows the saved recurrence', async () => {
      await open({ ...STUDY, recurrence: 'monthly', isRecurring: true });

      expect(text('.summary')).toBe('Repeats every month on the 1st day of the month');
    });

    it('shows legacy late-month dates as the last day of the month', async () => {
      await open({
        ...STUDY,
        recurrence: 'monthly',
        recurrenceDays: [31],
        isRecurring: true,
      });

      expect(text('.summary')).toBe('Repeats every month on the last day of the month');
      expect(el<HTMLSelectElement>('#task-recurrence-month-day-32').value).toBe('32');
    });

    it("shows a repeating task's streak above the form", async () => {
      await open({ ...STUDY, recurrence: 'daily', isRecurring: true });

      http.expectOne(`${URL}/1/streak`).flush({
        taskId: 1,
        currentStreak: 2,
        longestStreak: 5,
        lastCompletedOn: null,
        nextOccurrenceOn: null,
        timezone: 'Asia/Manila',
      });
      harness.detectChanges();
      expect(el('app-streak-detail')?.querySelector('h2')?.textContent?.trim()).toBe('Streak');
    });

    it('shows no streak for a task that does not repeat', async () => {
      await open();

      expect(el('app-streak-detail')).toBeNull();
      http.expectNone(`${URL}/1/streak`);
    });

    it('keeps Save off until something changes', async () => {
      await open();
      expect(saveButton().disabled).toBe(true);

      type('task-title', 'Study module 5');
      expect(saveButton().disabled).toBe(false);

      type('task-title', 'Study ILT Module 4');
      expect(saveButton().disabled).toBe(true);
    });

    it('sends only the changed details and confirms the save', async () => {
      await open();
      type('task-title', 'Study module 5');
      choose('task-priority', 'High');
      submit();

      const req = http.expectOne(`${URL}/1`);
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual({ title: 'Study module 5', priority: 'high' });
      req.flush({ taskId: 1, message: 'Task updated successfully' });
      harness.detectChanges();

      http.expectNone(`${URL}/1/schedule`);
      http.expectNone(`${URL}/1/due-date`);
      http.expectNone(`${URL}/1/recurrence`);
      expect(text('.form-notice')).toBe('Changes saved.');
      expect(saveButton().disabled).toBe(true);
    });

    it('sends a schedule change to its own endpoint only', async () => {
      await open();
      type('task-due-date', '2026-10-09');
      submit();

      const req = http.expectOne(`${URL}/1/due-date`);
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual({ dueDate: '2026-10-09' });
      req.flush({ ...TASK_REPLY, dueDate: '2026-10-09' });
      harness.detectChanges();

      expect(text('.form-notice')).toBe('Changes saved.');
      expect(value('task-due-date')).toBe('2026-10-09');
    });

    it('changes and removes the recurrence', async () => {
      await open();
      repeat('Weekly');
      submit();

      const start = http.expectOne(`${URL}/1/schedule`);
      expect(start.request.body).toEqual({ scheduledDate: '2026-10-02' });
      start.flush({ ...TASK_REPLY, scheduledDate: '2026-10-02' });

      const due = http.expectOne(`${URL}/1/due-date`);
      expect(due.request.body).toEqual({ dueDate: null });
      due.flush({ ...TASK_REPLY, scheduledDate: '2026-10-02', dueDate: null });

      const set = http.expectOne(`${URL}/1/recurrence`);
      expect(set.request.body).toEqual({
        recurrence: 'weekly',
        recurrenceDays: [5],
        recurrenceInterval: 1,
        recurrenceEndDate: null,
      });
      set.flush({
        ...TASK_REPLY,
        scheduledDate: '2026-10-02',
        dueDate: null,
        recurrence: 'weekly',
        recurrenceDays: [5],
      });
      harness.detectChanges();
      http.expectOne(`${URL}/1/streak`).flush({
        taskId: 1,
        currentStreak: 0,
        longestStreak: 0,
        lastCompletedOn: null,
        nextOccurrenceOn: null,
        timezone: 'Asia/Manila',
      });
      harness.detectChanges();
      expect(text('.summary')).toBe('Repeats every week on Fri');

      repeat('Never');
      submit();

      http.expectOne(`${URL}/1/streak`).flush({
        taskId: 1,
        currentStreak: 0,
        longestStreak: 0,
        lastCompletedOn: null,
        nextOccurrenceOn: null,
        timezone: 'Asia/Manila',
      });
      harness.detectChanges();
      expect(el('app-confirm-dialog')).toBeNull();

      const clear = http.expectOne(`${URL}/1/recurrence`);
      expect(clear.request.body).toEqual({
        recurrence: 'none',
        recurrenceDays: [],
        recurrenceInterval: 1,
        recurrenceEndDate: null,
      });
      clear.flush(TASK_REPLY);
    });

    it("shows a weekly task's days and end date, and saves a change to either", async () => {
      await open({
        ...STUDY,
        recurrence: 'weekly',
        isRecurring: true,
        recurrenceDays: [2, 4],
        recurrenceEndDate: '2026-12-31',
      });

      expect(checkedDays()).toEqual(['Tue', 'Thu']);
      expect(endsRadio('Date').checked).toBe(true);
      expect(value('task-recurrence-end-date')).toBe('2026-12-31');
      expect(saveButton().disabled).toBe(true);

      toggleDay('Saturday');
      endsRadio('Never').click();
      harness.detectChanges();
      submit();
      confirmResetWarning(2);

      const set = http.expectOne(`${URL}/1/recurrence`);
      expect(set.request.body).toEqual({
        recurrence: 'weekly',
        recurrenceDays: [2, 4, 6],
        recurrenceInterval: 1,
        recurrenceEndDate: null,
      });
      set.flush({ ...TASK_REPLY, recurrence: 'weekly', recurrenceDays: [2, 4, 6] });
    });

    it('saves details first, then clears the optional end date with null', async () => {
      await open({ ...STUDY, scheduledDate: '2026-09-28' });
      type('task-description', '');
      type('task-due-date', '');
      submit();

      const details = http.expectOne(`${URL}/1`);
      expect(details.request.body).toEqual({ description: null });
      details.flush({ taskId: 1, message: 'Task updated successfully' });

      const end = http.expectOne(`${URL}/1/due-date`);
      expect(end.request.body).toEqual({ dueDate: null });
      end.flush({ ...TASK_REPLY, scheduledDate: '2026-09-28', dueDate: null });
      harness.detectChanges();

      expect(text('.form-notice')).toBe('Changes saved.');
    });

    it('moves the task to another project', async () => {
      await open();
      choose('task-project', 'Gym');
      submit();

      expect(http.expectOne(`${URL}/1`).request.body).toEqual({ projectId: 11 });
    });

    it('offers only the unsaved part again when the schedule fails after the details saved', async () => {
      await open();
      type('task-title', 'Study module 5');
      type('task-due-date', '2026-10-09');
      submit();

      http.expectOne(`${URL}/1`).flush({ taskId: 1, message: 'Task updated successfully' });
      fail(`${URL}/1/due-date`, 400, 'Invalid due date');

      expect(messageFor('task-due-date')).toBe('Invalid due date');
      expect(saveButton().disabled).toBe(false);

      submit();
      http.expectNone(`${URL}/1`);
      expect(http.expectOne(`${URL}/1/due-date`).request.body).toEqual({
        dueDate: '2026-10-09',
      });
    });

    it('keeps the end date of a repeating task', async () => {
      await open({ ...STUDY, recurrence: 'weekly', isRecurring: true });

      expect(el('#task-due-date')).toBeNull();
      expect(saveButton().disabled).toBe(true);
      http.expectNone(`${URL}/1/due-date`);
    });

    it('clears a date with its Clear button', async () => {
      await open();
      el<HTMLButtonElement>('button[aria-label="Clear due date"]').click();
      harness.detectChanges();
      submit();

      expect(http.expectOne(`${URL}/1/due-date`).request.body).toEqual({ dueDate: null });
    });

    it('shows "Task not found" and refreshes the list when the save returns 404', async () => {
      await open();
      type('task-title', 'Study module 5');
      submit();
      fail(`${URL}/1`, 404, 'Invalid updating task.');

      expect(text('.form-error')).toBe('Task not found.');
      http.expectOne(`${URL}?projectId=10&${LIST_QUERY}`).flush([]);
    });

    it('shows "Task not found" when the task cannot be loaded', async () => {
      await harness.navigateByUrl('/projects/10/tasks/99/edit');
      flushProjects(false);
      fail(`${URL}/99`, 404, 'Task not found');

      expect(text('.message p')).toBe('Task not found.');
      expect(el('form')).toBeNull();
    });

    it('treats a non-numeric task id as not found without a task request', async () => {
      await harness.navigateByUrl('/projects/10/tasks/abc/edit');
      flushProjects(false);

      expect(text('.message p')).toBe('Task not found.');
    });

    it('offers a retry when loading fails', async () => {
      await harness.navigateByUrl('/projects/10/tasks/1/edit');
      flushProjects(false);
      fail(`${URL}/1`, 500);

      el<HTMLButtonElement>('.message button').click();
      http.expectOne(`${URL}/1`).flush(TASK_REPLY);
      harness.detectChanges();
      flushLabels();

      expect(value('task-title')).toBe('Study ILT Module 4');
    });
  });
});
