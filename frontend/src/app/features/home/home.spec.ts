import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../../../environments/environment';
import { TaskService } from '../tasks/task-crud/services/task.service';
import { PROJECTS_ROUTES } from '../projects/projects.routes';
import { Home } from './home';
import { DashboardStore } from './dashboard.store';

const PROJECTS_URL = `${environment.apiBaseUrl}/api/projects`;
const TASKS_URL = `${environment.apiBaseUrl}/api/tasks`;
const LABELS_URL = `${environment.apiBaseUrl}/api/labels`;
const ALL_TASKS_URL = `${TASKS_URL}?status=all&pageSize=100&page=1`;
const INBOX = {
  id: 1,
  name: 'Inbox',
  description: null,
  color: null,
  isInbox: true,
  isFavorite: false,
  isArchived: false,
  sortOrder: 0,
};

@Component({ template: '' })
class Blank {}

describe('Home tabs', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;
  let router: Router;

  const page = () => harness.routeNativeElement as HTMLElement;
  const el = <T extends HTMLElement>(selector: string) =>
    page().querySelector(selector) as T | null;
  const tab = (id: string) => el<HTMLButtonElement>(`#tab-${id}`)!;
  const panelId = () => el('[role="tabpanel"]')?.id;

  function flushProjects(projects: unknown[] = []): void {
    http.expectOne(`${PROJECTS_URL}?isArchived=false`).flush(projects);
    http.expectOne(`${PROJECTS_URL}?isArchived=true`).flush([]);
  }

  async function settle(): Promise<void> {
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  function loadTasksTab(): void {
    flushProjects([INBOX]);
    http.expectOne(ALL_TASKS_URL).flush([]);
    // The filter bar's label choices.
    http.expectOne(LABELS_URL).flush([]);
    harness.detectChanges();
  }

  function loadDashboardTab(tasks: unknown[] = []): void {
    flushProjects([INBOX]);
    http.expectOne(ALL_TASKS_URL).flush(tasks);
    harness.detectChanges();
  }

  function flushStreak(taskId: number): void {
    http.expectOne(`${TASKS_URL}/${taskId}/streak`).flush({
      taskId,
      currentStreak: 0,
      longestStreak: 0,
      lastCompletedOn: null,
      nextOccurrenceOn: null,
      timezone: 'UTC',
    });
  }

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'home', component: Home },
          { path: 'projects/:projectId/tasks', component: Blank },
          { path: 'settings/profile', component: Blank },
          { path: 'projects', children: PROJECTS_ROUTES },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => http.verify());

  it('opens on the dashboard with its tab selected', async () => {
    await harness.navigateByUrl('/home');
    loadDashboardTab();

    expect(panelId()).toBe('panel-dashboard');
    expect(tab('dashboard').getAttribute('aria-selected')).toBe('true');
    expect(tab('tasks').getAttribute('aria-selected')).toBe('false');
    expect(tab('dashboard').tabIndex).toBe(0);
    expect(tab('projects').tabIndex).toBe(-1);
    // Nothing slides on first load.
    expect(el('[role="tabpanel"]')?.hasAttribute('data-slide')).toBe(false);
  });

  it('refreshes the calendar with the single next instance after a recurring task is completed', async () => {
    const recurring = {
      id: 31,
      projectId: 1,
      title: 'Daily task',
      description: null,
      priority: 'low',
      scheduledDate: '2026-11-30',
      dueDate: null,
      recurrence: 'daily',
      recurrenceDays: [],
      recurrenceInterval: 1,
      recurrenceEndDate: null,
      isDone: false,
      doneAt: null,
      createdAt: '2026-11-01T00:00:00.000Z',
      updatedAt: '2026-11-01T00:00:00.000Z',
      labels: [],
    };
    await harness.navigateByUrl('/home');
    loadDashboardTab([recurring]);
    const store = harness.routeDebugElement!.injector.get(DashboardStore);
    flushStreak(31);

    TestBed.inject(TaskService).update(31, { completedAt: '2026-11-30T12:00:00.000Z' }).subscribe();
    http.expectOne(`${TASKS_URL}/31`).flush({
      id: 31,
      isDone: true,
      doneAt: '2026-11-30T12:00:00.000Z',
      position: 0,
    });
    flushStreak(31);
    http.expectOne(ALL_TASKS_URL).flush([
      { ...recurring, isDone: true, doneAt: '2026-11-30T12:00:00.000Z' },
      {
        ...recurring,
        id: 32,
        scheduledDate: '2026-12-01',
        isDone: false,
        doneAt: null,
      },
    ]);
    await settle();
    flushStreak(32);

    expect(store.tasksByDay().get('2026-12-01')?.[0]).toMatchObject({
      id: 32,
      title: 'Daily task',
      done: false,
    });
  });

  it('swaps the content in place and keeps the tab in the URL', async () => {
    await harness.navigateByUrl('/home');
    loadDashboardTab();
    const home = harness.routeDebugElement?.componentInstance;

    tab('tasks').click();
    await settle();
    loadTasksTab();

    expect(router.url).toBe('/home?tab=tasks');
    expect(panelId()).toBe('panel-tasks');
    expect(el('#panel-tasks app-tasks-page')).toBeTruthy();
    expect(el('[role="tabpanel"]')?.getAttribute('data-slide')).toBe('right');
    // Same component instance: the page was not reloaded.
    expect(harness.routeDebugElement?.componentInstance).toBe(home);
  });

  it('slides in from the left when going back to an earlier tab', async () => {
    await harness.navigateByUrl('/home?tab=tasks');
    loadTasksTab();

    tab('dashboard').click();
    await settle();
    loadDashboardTab();

    expect(router.url).toBe('/home');
    expect(panelId()).toBe('panel-dashboard');
    expect(el('[role="tabpanel"]')?.getAttribute('data-slide')).toBe('left');
  });

  it('shows the projects list in the Projects tab', async () => {
    await harness.navigateByUrl('/home');
    loadDashboardTab();

    tab('projects').click();
    await settle();

    expect(panelId()).toBe('panel-projects');
    flushProjects();
    harness.detectChanges();
    expect(el('#panel-projects h1')?.textContent).toContain('Projects');
  });

  it('moves the pill with the selected tab', async () => {
    await harness.navigateByUrl('/home?tab=projects');
    flushProjects();

    expect(el('[role="tablist"]')?.style.getPropertyValue('--tab-index')).toBe('2');
  });

  it('moves between tabs with the arrow keys', async () => {
    await harness.navigateByUrl('/home');
    loadDashboardTab();

    el('[role="tablist"]')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }),
    );
    await settle();

    expect(router.url).toBe('/home?tab=projects');
    flushProjects();

    el('[role="tablist"]')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Home', bubbles: true }),
    );
    await settle();
    loadDashboardTab();
    expect(router.url).toBe('/home');
  });

  describe('All Tasks creation action', () => {
    it('opens the task dialog within the dashboard', async () => {
      await harness.navigateByUrl('/home');
      loadDashboardTab();

      el<HTMLButtonElement>('#all-tasks button.new')!.click();
      await settle();
      http.match(LABELS_URL).forEach((request) => request.flush([]));
      await settle();

      expect(router.url).toBe('/home');
      expect(el('header.topbar')).toBeTruthy();
      expect(el('#all-tasks [role="dialog"]')).toBeTruthy();
      expect(el('#all-tasks #task-title')).toBeTruthy();
    });
  });

  describe('Tasks tab creation action', () => {
    it('opens the New Task dialog with Inbox selected', async () => {
      await harness.navigateByUrl('/home?tab=tasks');
      loadTasksTab();

      el<HTMLButtonElement>('#panel-tasks button.new')!.click();
      await settle();
      http.expectOne(LABELS_URL).flush([]);

      expect(router.url).toBe('/home?tab=tasks');
      expect(el('[role="dialog"] app-recurrence-picker')).toBeTruthy();
      expect(el<HTMLSelectElement>('#task-project')!.selectedOptions[0].textContent).toContain(
        'Inbox',
      );
    });

    it('saves a task without leaving the Tasks tab', async () => {
      await harness.navigateByUrl('/home?tab=tasks');
      loadTasksTab();

      el<HTMLButtonElement>('#panel-tasks button.new')!.click();
      await settle();
      http.expectOne(LABELS_URL).flush([]);
      const title = el<HTMLInputElement>('#task-title')!;
      title.value = 'Stay on this tab';
      title.dispatchEvent(new Event('input'));
      el('[role="dialog"] form')!.dispatchEvent(new Event('submit'));

      const createdTask = {
        id: 11,
        projectId: 1,
        title: 'Stay on this tab',
        description: null,
        priority: 'low',
        scheduledDate: null,
        dueDate: null,
        recurrence: 'none',
        recurrenceDays: [],
        recurrenceEndDate: null,
        isDone: false,
        doneAt: null,
        createdAt: '2026-09-01T00:00:00.000Z',
        updatedAt: '2026-09-01T00:00:00.000Z',
        labels: [],
      };
      http.expectOne(TASKS_URL).flush(createdTask);
      await settle();
      http.expectOne(ALL_TASKS_URL).flush([createdTask]);
      await settle();

      expect(router.url).toBe('/home?tab=tasks');
      expect(el('#panel-tasks .task .title')?.textContent).toContain('Stay on this tab');
    });
  });

  it('sends the old /projects address to the Projects tab', async () => {
    await harness.navigateByUrl('/projects');
    flushProjects();

    expect(router.url).toBe('/home?tab=projects');
    expect(panelId()).toBe('panel-projects');
  });

  describe('new project popup', () => {
    const newProject = () => el<HTMLButtonElement>('.title-row button.new')!;

    it('opens over the Projects tab, keeping the top bar and the URL', async () => {
      await harness.navigateByUrl('/home?tab=projects');
      flushProjects();
      harness.detectChanges();

      newProject().click();
      await settle();

      expect(router.url).toBe('/home?tab=projects');
      expect(el('header.topbar')).toBeTruthy();
      expect(el('[role="dialog"]')).toBeTruthy();
      expect(el('#panel-projects app-projects-page')).toBeTruthy();
    });

    it('sends the old /projects/new address to the Projects tab', async () => {
      await harness.navigateByUrl('/projects/new');
      flushProjects();

      expect(router.url).toBe('/home?tab=projects');
      expect(panelId()).toBe('panel-projects');
    });
  });

  describe('single Projects page', () => {
    it('has no Organize subtab or other project subtabs', async () => {
      await harness.navigateByUrl('/home?tab=projects');
      flushProjects();
      harness.detectChanges();

      expect(el('nav[aria-label="Project views"]')).toBeNull();
      expect(el('#panel-projects app-projects-page')).toBeTruthy();
    });

    it('sends the old /projects/organize address to the Projects page', async () => {
      await harness.navigateByUrl('/projects/organize');
      flushProjects();
      harness.detectChanges();

      expect(router.url).toBe('/home?tab=projects');
      expect(el('#panel-projects app-projects-page')).toBeTruthy();
    });
  });

  it('falls back to the dashboard for an unknown tab', async () => {
    await harness.navigateByUrl('/home?tab=nope');
    loadDashboardTab();

    expect(panelId()).toBe('panel-dashboard');
  });
});
