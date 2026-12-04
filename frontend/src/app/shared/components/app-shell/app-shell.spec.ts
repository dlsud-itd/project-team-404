import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../../../../environments/environment';
import { AppShell } from './app-shell';

@Component({ template: '<p class="page-content">Page</p>' })
class Blank {}

describe('AppShell', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  const page = () => harness.routeNativeElement as HTMLElement;
  const el = <T extends HTMLElement>(selector: string) =>
    page().querySelector(selector) as T | null;
  const projectUrl = `${environment.apiBaseUrl}/api/projects`;
  const taskUrl = `${environment.apiBaseUrl}/api/tasks`;

  async function settle(): Promise<void> {
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  function flushProjects(): void {
    http.match((request) => request.url === projectUrl).forEach((request) => request.flush([]));
  }

  function flushCalendarTasks(): void {
    http
      .expectOne((request) => request.url === taskUrl && request.params.get('status') === 'all')
      .flush([]);
  }

  async function open(url: string): Promise<void> {
    await harness.navigateByUrl(url);
    flushProjects();
    flushCalendarTasks();
    await settle();
  }

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: '',
            component: AppShell,
            children: [
              { path: 'home', component: Blank },
              { path: 'projects/:projectId/tasks', component: Blank },
              { path: 'projects/:projectId/edit', component: Blank },
              { path: 'settings/profile', component: Blank },
            ],
          },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => http.verify());

  it.each(['/projects/10/tasks', '/projects/10/edit'])(
    'shows the sidebar and top bar above the page at %s',
    async (url) => {
      await open(url);

      expect(el('header.topbar')).toBeTruthy();
      expect(el('app-navigation-sidebar')).toBeTruthy();
      expect(el('.page-content')).toBeTruthy();
      expect(el('.sidebar a[href="/dashboard"]')?.textContent?.trim()).toBe('Dashboard');
    },
  );

  it('keeps the sidebar on settings pages', async () => {
    await open('/settings/profile');

    expect(el('header.topbar')).toBeTruthy();
    expect(el('app-navigation-sidebar')).toBeTruthy();
    expect(el('.sidebar a[href="/dashboard"]')?.textContent?.trim()).toBe('Dashboard');
    expect(el('.layout')?.classList).not.toContain('no-sidebar');
    expect(el('.page-content')).toBeTruthy();
  });

  it('keeps focus views in the top bar and management destinations in the sidebar', async () => {
    await open('/projects/10/tasks');

    expect(el('[role="tablist"]')).toBeNull();
    const sidebarLinks = () =>
      [...page().querySelectorAll('.sidebar a')].map((link) => link.textContent?.trim());
    // Priorities, Labels and Statuses wait behind a closed "More".
    // Archive is pinned on its own at the foot of the sidebar.
    expect(sidebarLinks()).toEqual(['Dashboard', 'Inbox', 'Tasks', 'Projects', 'Archive']);
    const more = el<HTMLButtonElement>('.more-toggle')!;
    expect(more.textContent?.trim()).toBe('More');
    expect(more.getAttribute('aria-expanded')).toBe('false');

    more.click();
    await settle();
    expect(more.getAttribute('aria-expanded')).toBe('true');
    expect(sidebarLinks()).toEqual([
      'Dashboard',
      'Inbox',
      'Tasks',
      'Projects',
      'Priorities',
      'Labels',
      'Statuses',
      'Archive',
    ]);

    // Today, Upcoming, Overdue and Completed open from the Dashboard, not a Focus menu.
    expect(el('.focus-trigger')).toBeNull();
  });

  it('can collapse and expand the persistent navigation', async () => {
    await open('/projects/10/tasks');

    el<HTMLButtonElement>('.collapse-toggle')!.click();
    await settle();

    expect(el('app-navigation-sidebar nav')?.hasAttribute('hidden')).toBe(true);
    expect(el('button[aria-label="Expand sidebar"]')).toBeTruthy();
    // Collapsed, the sidebar keeps an icon for each destination.
    expect(
      [...page().querySelectorAll('.rail .rail-link')]
        .slice(0, 7)
        .map((link) => link.getAttribute('aria-label')),
    ).toEqual(['Dashboard', 'Inbox', 'Tasks', 'Projects', 'Priorities', 'Labels', 'Statuses']);

    el<HTMLButtonElement>('.collapse-toggle')!.click();
    await settle();

    expect(el('app-navigation-sidebar nav')?.hasAttribute('hidden')).toBe(false);
    expect(el('.rail')).toBeNull();
  });

  it.each(['/projects/10/tasks', '/projects/10/edit', '/settings/profile'])(
    'does not show a global task action on %s',
    async (url) => {
      await open(url);

      expect(el('button.new-task')).toBeNull();
    },
  );
});
