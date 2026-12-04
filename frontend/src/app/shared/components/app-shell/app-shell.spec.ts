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

  it('keeps the desktop sidebar non-scrollable', async () => {
    await open('/projects/10/tasks');

    expect(getComputedStyle(el('.sidebar')!).overflowY).toBe('hidden');
  });

  it('keeps focus views in the top bar and management destinations in a sidebar menu', async () => {
    await open('/projects/10/tasks');

    expect(el('[role="tablist"]')).toBeNull();
    const sidebarLinks = () =>
      [...page().querySelectorAll('.sidebar a')].map((link) => link.textContent?.trim());
    const moreMenuLinks = () =>
      [...document.querySelectorAll('.cdk-overlay-container [cdkMenu] a')].map((link) =>
        link.textContent?.trim(),
      );
    expect(sidebarLinks()).toEqual(['Dashboard', 'Inbox', 'Tasks', 'Projects', 'Archive']);
    const more = el<HTMLButtonElement>('.more-toggle')!;
    expect(more.textContent?.trim()).toBe('More');
    expect(more.getAttribute('aria-expanded')).toBe('false');

    more.click();
    await settle();
    expect(more.getAttribute('aria-expanded')).toBe('true');
    expect(sidebarLinks()).toEqual(['Dashboard', 'Inbox', 'Tasks', 'Projects', 'Archive']);
    expect(moreMenuLinks()).toEqual(['Priorities', 'Labels', 'Statuses']);

    // Today, Upcoming, Overdue and Completed open from the Dashboard, not a Focus menu.
    expect(el('.focus-trigger')).toBeNull();
  });

  it('can collapse and expand the persistent navigation', async () => {
    await open('/projects/10/tasks');

    el<HTMLButtonElement>('.collapse-toggle')!.click();
    await settle();

    expect(el('app-navigation-sidebar nav')?.hasAttribute('hidden')).toBe(true);
    expect(el('button[aria-label="Expand sidebar"]')).toBeTruthy();
    // The filter destinations are grouped behind the More icon in the collapsed rail.
    expect(
      [...page().querySelectorAll('.rail .rail-link')].map((link) =>
        link.getAttribute('aria-label'),
      ),
    ).toEqual(['Dashboard', 'Inbox', 'Tasks', 'Projects', 'More', 'Archive']);

    page().querySelector<HTMLButtonElement>('.rail .rail-link[aria-label="More"]')?.click();
    await settle();
    expect(
      [...document.querySelectorAll('.cdk-overlay-container [cdkMenu] a')].map((link) =>
        link.textContent?.trim(),
      ),
    ).toEqual(['Priorities', 'Labels', 'Statuses']);

    el<HTMLButtonElement>('.collapse-toggle')!.click();
    await settle();

    expect(el('app-navigation-sidebar nav')?.hasAttribute('hidden')).toBe(false);
    expect(el('.rail')).toBeNull();
  });

  it('widens the layout while the mouse is over the collapsed sidebar', async () => {
    await open('/projects/10/tasks');
    el<HTMLButtonElement>('.collapse-toggle')!.click();
    await settle();
    // A mouse on a wide screen.
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    try {
      vi.useFakeTimers();
      const sidebar = el('.sidebar')!;
      sidebar.dispatchEvent(new MouseEvent('mouseenter'));
      vi.advanceTimersByTime(200);
      harness.detectChanges();
      expect(sidebar.classList).toContain('peek');
      expect(el('.layout')?.classList).toContain('peek');
      expect(el('app-navigation-sidebar nav')?.hasAttribute('hidden')).toBe(false);
      expect(el('.rail')).toBeNull();

      // Leaving it slides it back to the icon rail; the sidebar stays collapsed.
      sidebar.dispatchEvent(new MouseEvent('mouseleave'));
      vi.advanceTimersByTime(300);
      harness.detectChanges();
      expect(sidebar.classList).not.toContain('peek');
      expect(el('.layout')?.classList).not.toContain('peek');
      expect(el('.rail')).toBeTruthy();

      // Its panel button keeps it open.
      sidebar.dispatchEvent(new MouseEvent('mouseenter'));
      vi.advanceTimersByTime(200);
      harness.detectChanges();
      el<HTMLButtonElement>('.collapse-toggle')!.click();
      harness.detectChanges();
      expect(sidebar.classList).not.toContain('collapsed');
      expect(el('button[aria-label="Collapse sidebar"]')).toBeTruthy();
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });

  it.each(['/projects/10/tasks', '/projects/10/edit', '/settings/profile'])(
    'does not show a global task action on %s',
    async (url) => {
      await open(url);

      expect(el('button.new-task')).toBeNull();
    },
  );
});
