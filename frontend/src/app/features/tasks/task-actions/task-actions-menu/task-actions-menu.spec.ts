import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SessionService } from '../../../auth/session/session.service';
import { taskMenuItem, taskMenuItems } from '../../shared/testing/task-actions-menu';
import { TaskActionsService } from '../task-actions.service';
import type { TaskActionTarget } from '../task-actions.types';

const TARGET: TaskActionTarget = {
  taskId: 7,
  projectId: 10,
  title: 'Book groceries',
  statusId: null,
  isDone: false,
  isRecurring: false,
  priorityId: 2,
  labelIds: [3],
};

describe('TaskActionsMenu', () => {
  let actions: TaskActionsService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: SessionService, useValue: { currentUser: () => ({ timezone: 'UTC' }) } },
      ],
    });
    actions = TestBed.inject(TaskActionsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    actions.closeMenu(false);
    http.verify();
  });

  /** Opens the menu and lets it render. */
  function open(target: TaskActionTarget = TARGET, changed?: () => void): void {
    actions.openMenu(target, { x: 0, y: 0 }, changed ? { changed } : {});
    TestBed.tick();
  }

  function choose(label: string): void {
    taskMenuItem(label)!.click();
    TestBed.tick();
  }

  it('shows the current priority and changes it from the Priority panel', () => {
    const changed = vi.fn();
    open(TARGET, changed);
    expect(taskMenuItem('Priority')!.querySelector('.hint')?.textContent?.trim()).toBe('Medium');

    choose('Priority');
    expect(taskMenuItem('Medium')!.getAttribute('aria-checked')).toBe('true');
    choose('High');

    const request = http.expectOne((req) => req.url.endsWith('/api/tasks/7'));
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toMatchObject({ priority: 'high' });
    request.flush({ id: 7, isDone: false, doneAt: null, position: 0, updatedAt: '' });
    expect(changed).toHaveBeenCalled();
    expect(taskMenuItems()).toEqual([]);
  });

  it('ticks labels on and off from the Labels panel, refreshing the view once on close', () => {
    const changed = vi.fn();
    open(TARGET, changed);
    choose('Labels');
    http
      .expectOne((req) => req.url.endsWith('/api/labels'))
      .flush([
        { id: 3, name: 'Beta', color: null },
        { id: 4, name: 'Errands', color: '#2563EB' },
      ]);
    TestBed.tick();
    expect(taskMenuItem('Beta')!.getAttribute('aria-checked')).toBe('true');
    expect(taskMenuItem('Errands')!.getAttribute('aria-checked')).toBe('false');

    choose('Errands');
    const add = http.expectOne(
      (req) => req.url.endsWith('/api/tasks/7/labels') && req.method === 'POST',
    );
    expect(add.request.body).toEqual({ labelIds: [4] });
    add.flush({});
    http
      .expectOne((req) => req.url.endsWith('/api/tasks/7/labels') && req.method === 'GET')
      .flush([
        { id: 3, name: 'Beta', color: null },
        { id: 4, name: 'Errands', color: '#2563EB' },
      ]);
    TestBed.tick();

    // The menu stays open for more changes; the view refreshes when it closes.
    expect(taskMenuItem('Errands')!.getAttribute('aria-checked')).toBe('true');
    expect(changed).not.toHaveBeenCalled();
    actions.closeMenu(false);
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it("fetches the task's labels when the view doesn't have them", () => {
    open({ ...TARGET, labelIds: null });
    choose('Labels');
    http.expectOne((req) => req.url.endsWith('/api/labels')).flush([{ id: 3, name: 'Beta' }]);
    http
      .expectOne((req) => req.url.endsWith('/api/tasks/7/labels') && req.method === 'GET')
      .flush([{ id: 3, name: 'Beta', color: null }]);
    TestBed.tick();

    expect(taskMenuItem('Beta')!.getAttribute('aria-checked')).toBe('true');
  });

  it('shows the day Postpone would move a repeating task to, like Next week', () => {
    open({ ...TARGET, isRecurring: true, recurrence: 'weekly' });
    choose('Reschedule');
    http
      .expectOne((req) => req.url.endsWith('/api/tasks/7/postpone-date'))
      .flush({ date: '2026-12-07' });
    TestBed.tick();

    expect(taskMenuItem('Postpone')!.querySelector('.hint')?.textContent?.trim()).toBe(
      'Mon, Dec 7',
    );
  });

  it('turns Postpone off when the series has no later repeat', () => {
    open({ ...TARGET, isRecurring: true });
    choose('Reschedule');
    http
      .expectOne((req) => req.url.endsWith('/api/tasks/7/postpone-date'))
      .flush(
        { error: 'This task has no later occurrence' },
        { status: 409, statusText: 'Conflict' },
      );
    TestBed.tick();

    const postpone = taskMenuItem('Postpone')!;
    expect(postpone.disabled).toBe(true);
    expect(postpone.querySelector('.hint')?.textContent?.trim()).toBe('No later repeat');
  });

  it('offers no Postpone (and asks for no date) for a one-off task', () => {
    open();
    choose('Reschedule');

    expect(taskMenuItem('Postpone')).toBeUndefined();
    http.expectNone((req) => req.url.endsWith('/postpone-date'));
  });

  it('reschedules a one-off task to a day picked under Custom date', () => {
    vi.spyOn(actions, 'today').mockReturnValue('2026-12-03');
    open({ ...TARGET, dueDate: '2026-12-10' });
    choose('Reschedule');
    expect(document.querySelector('app-reschedule-calendar')).toBeNull();

    choose('Custom date');
    const calendar = document.querySelector('app-reschedule-calendar')!;
    expect(calendar.querySelector('.month')?.textContent).toContain('December 2026');
    // The task's current day is marked; days before today can't be picked.
    expect(calendar.querySelector('[data-date="2026-12-10"]')?.getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(calendar.querySelector<HTMLButtonElement>('[data-date="2026-12-02"]')!.disabled).toBe(
      true,
    );

    calendar.querySelector<HTMLButtonElement>('[data-date="2026-12-18"]')!.click();
    TestBed.tick();

    const request = http.expectOne((req) => req.url.endsWith('/api/tasks/7/reschedule'));
    expect(request.request.body).toEqual({ date: '2026-12-18' });
    // Sent the same way as Today or Next week, which close the menu.
    expect(document.querySelector('app-task-actions-menu')).toBeNull();
    request.flush(null, { status: 500, statusText: 'Server Error' });
  });

  it('offers no Custom date for a repeating task', () => {
    open({ ...TARGET, isRecurring: true });
    choose('Reschedule');
    http.expectOne((req) => req.url.endsWith('/postpone-date')).flush({ date: '2026-12-07' });

    expect(taskMenuItem('Custom date')).toBeUndefined();
  });

  it('checks Done for a completed task and omits the Default tag in Change status', () => {
    const changed = vi.fn();
    open({ ...TARGET, statusId: 1, isDone: true }, changed);
    choose('Change status');
    http
      .expectOne((req) => req.url.endsWith('/api/statuses'))
      .flush([
        {
          id: 1,
          name: 'Not started',
          color: null,
          category: 'todo',
          isDefault: true,
          sortOrder: 0,
        },
        {
          id: 2,
          name: 'In progress',
          color: null,
          category: 'in_progress',
          isDefault: true,
          sortOrder: 1,
        },
        { id: 3, name: 'Done', color: null, category: 'complete', isDefault: true, sortOrder: 2 },
      ]);
    TestBed.tick();

    expect(taskMenuItem('Done')!.getAttribute('aria-checked')).toBe('true');
    expect(taskMenuItem('Not started')!.getAttribute('aria-checked')).toBe('false');
    expect(document.querySelector('app-task-actions-menu')!.textContent).not.toContain('Default');

    // Picking Not started still saves, even though the stale target had statusId: 1.
    choose('Not started');
    const request = http.expectOne((req) => req.url.endsWith('/api/tasks/7'));
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ statusId: 1 });
    request.flush({
      id: 7,
      isDone: false,
      doneAt: null,
      position: 0,
      updatedAt: '',
      statusId: 1,
      status: { id: 1, name: 'Not started', color: null, category: 'todo' },
    });
    expect(changed).toHaveBeenCalled();
  });
});
