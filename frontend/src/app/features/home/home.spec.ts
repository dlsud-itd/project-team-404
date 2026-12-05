import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { CdkDropList } from '@angular/cdk/drag-drop';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import { environment } from '../../../environments/environment';
import { PROJECTS_ROUTES } from '../projects/projects.routes';
import { TASK_QUERY_DEBOUNCE_MS } from '../tasks/task-organization/state/task-query.store';
import { Home } from './home';
import { NavigationSidebarState } from '../../shared/components/navigation-sidebar/navigation-sidebar-state';
import {
  cancelOptionsDialog,
  chooseOption,
  optionsChoices,
  saveOptionsDialog,
} from '../../shared/testing/options-dialog';

const PROJECTS_URL = `${environment.apiBaseUrl}/api/projects`;
const TASKS_URL = `${environment.apiBaseUrl}/api/tasks`;
const LABELS_URL = `${environment.apiBaseUrl}/api/labels`;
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
const FAVORITE = {
  ...INBOX,
  id: 2,
  name: 'Studio',
  isInbox: false,
  isFavorite: true,
  sortOrder: 1,
};
const FAVORITE_TWO = {
  ...FAVORITE,
  id: 3,
  name: 'Garden',
  sortOrder: 2,
};

@Component({ template: '' })
class Blank {}

describe('Home navigation', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;
  let router: Router;

  const page = () => harness.routeNativeElement as HTMLElement;
  const el = <T extends HTMLElement>(selector: string) =>
    page().querySelector(selector) as T | null;
  const navLink = (name: string) =>
    [
      ...page().querySelectorAll<HTMLAnchorElement>('.sidebar a'),
      ...document.querySelectorAll<HTMLAnchorElement>('.cdk-overlay-container a'),
    ].find((link) => link.textContent?.trim() === name)!;
  const openMore = () => {
    el<HTMLButtonElement>('.more-toggle')!.click();
    harness.detectChanges();
  };
  const SORT_LABELS: Record<string, string> = {
    custom: 'Custom',
    alphabetical: 'Alphabetical',
    'recently-accessed': 'Recently accessed',
  };

  /** The Favorite Projects sort icon; it is the sidebar's only sort menu. */
  function favoritesSortTrigger(): HTMLButtonElement {
    return [...page().querySelectorAll<HTMLButtonElement>('.sort-controls .icon-trigger')].find(
      (button) => button.getAttribute('aria-label')?.startsWith('Sort Favorite Projects'),
    )!;
  }

  function chooseSidebarSort(_section: 'favorites', value: string): void {
    favoritesSortTrigger().click();
    harness.detectChanges();
    chooseOption(SORT_LABELS[value]);
    saveOptionsDialog();
    harness.detectChanges();
  }

  function flushProjects(projects: unknown[] = [INBOX]): void {
    http.expectOne(`${PROJECTS_URL}?isArchived=false`).flush(projects);
    http.expectOne(`${PROJECTS_URL}?isArchived=true`).flush([]);
  }

  function flushTaskList(projectId?: number): void {
    const request = http.expectOne(
      (candidate) =>
        candidate.url === TASKS_URL &&
        candidate.params.get('status') !== 'all' &&
        candidate.params.get('status') !== 'completed' &&
        candidate.params.get('pageSize') === '100' &&
        candidate.params.get('page') === '1',
    );
    expect(request.request.params.get('projectId')).toBe(
      projectId === undefined ? null : String(projectId),
    );
    request.flush([]);
  }

  function flushCalendarTasks(): void {
    http
      .expectOne(
        (candidate) =>
          candidate.url === TASKS_URL &&
          candidate.params.get('status') === 'all' &&
          candidate.params.get('pageSize') === '100' &&
          candidate.params.get('page') === '1',
      )
      .flush([]);
  }

  /** The list view of Inbox and Tasks also loads its Completed section. */
  function flushCompletedSection(): void {
    http
      .match(
        (candidate) =>
          candidate.url === TASKS_URL && candidate.params.get('status') === 'completed',
      )
      .forEach((request) => !request.cancelled && request.flush([]));
  }

  async function settle(): Promise<void> {
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  /** Today, Upcoming, Overdue and Completed open from the Dashboard's cards, by URL. */
  const SECTION_URLS: Record<string, string> = {
    Today: '/home?tab=today&due=today',
    Upcoming: '/home?tab=upcoming&taskView=list&due=after-today',
    Overdue: '/home?tab=overdue&due=overdue',
    Completed: '/home?tab=completed&taskView=list',
  };

  async function openSection(name: string): Promise<void> {
    await harness.navigateByUrl(SECTION_URLS[name]);
    await settle();
  }

  async function openHome(url = '/home', projects: unknown[] = [INBOX]): Promise<void> {
    await harness.navigateByUrl(url);
    flushProjects(projects);
    flushTaskList(
      url.includes('project=2') ? 2 : url.includes('tab=inbox') || url === '/home' ? 1 : undefined,
    );
    flushCalendarTasks();
    http.expectOne(LABELS_URL).flush([]);
    await settle();
    flushCompletedSection();
    await settle();
  }

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'home', component: Home },
          { path: 'projects/:projectId/tasks', component: Blank },
          { path: 'settings/profile', component: Blank },
          { path: 'projects', children: PROJECTS_ROUTES },
          { path: 'dashboard', pathMatch: 'full', redirectTo: '/home' },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: TASK_QUERY_DEBOUNCE_MS, useValue: 0 },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    try {
      flushCompletedSection();
      http.verify();
    } finally {
      TestBed.resetTestingModule();
    }
  });

  it('opens the Inbox by default and replaces the old top-bar tabs with a sidebar', async () => {
    await openHome();

    expect(el('#all-tasks-heading')?.textContent?.trim()).toBe('Inbox');
    expect(el('.description')?.textContent?.trim()).toContain('Capture quick tasks');
    expect(navLink('Inbox').getAttribute('aria-current')).toBe('page');
    expect(el('header.topbar')).toBeTruthy();
    expect(el('[role="tablist"]')).toBeNull();
    expect(page().textContent).not.toContain('panel-dashboard');
  });

  it('starts a task on a day picked in the sidebar calendar that has none', async () => {
    await openHome();
    const before = router.url;

    const date = el<HTMLButtonElement>('.sidebar [data-date]')!.dataset['date']!;
    el<HTMLButtonElement>(`.sidebar [data-date="${date}"]`)!.click();
    await settle();

    // No task that day: the new-task form opens with it as the end date, on the same page.
    expect(router.url).toBe(`${before}?modal=new-task&modalDate=${date}`);
    expect(el('#new-task-title')).toBeTruthy();
    const [year, month, day] = date.split('-');
    expect(el<HTMLInputElement>('#task-due-date')?.value).toBe(`${month}/${day}/${year}`);
    expect(el('app-day-tasks-dialog')).toBeNull();
    http
      .match((r) => r.url.includes('/api/statuses') || r.url.endsWith('/api/labels'))
      .forEach((r) => !r.cancelled && r.flush([]));
  });

  it('highlights a favorite project instead of also highlighting Tasks', async () => {
    await openHome('/home', [INBOX, FAVORITE, FAVORITE_TWO]);

    navLink('Studio').click();
    await settle();
    flushTaskList(2);
    flushCompletedSection();
    await settle();

    expect(navLink('Studio').getAttribute('aria-current')).toBe('page');
    expect(navLink('Tasks').getAttribute('aria-current')).toBeNull();
  });

  it('maps old dashboard tab links to the Inbox', async () => {
    await openHome();
    await harness.navigateByUrl('/home?tab=dashboard');
    await settle();

    expect(el('#all-tasks-heading')?.textContent?.trim()).toBe('Inbox');
    expect(navLink('Inbox').getAttribute('aria-current')).toBe('page');
  });

  it('offers the three sort modes for Favorite projects and sorts them alphabetically', async () => {
    await openHome('/home', [INBOX, FAVORITE, FAVORITE_TWO]);

    // Only Favorite projects has a heading and a sort menu; the main links are a plain list.
    expect(
      [...page().querySelectorAll('.section-heading')].map((h) => h.textContent?.trim()),
    ).toEqual([expect.stringContaining('Favorite Projects')]);
    expect(page().querySelectorAll('.sort-controls')).toHaveLength(1);

    favoritesSortTrigger().click();
    harness.detectChanges();
    // A plain order, with no ascending / descending to pick.
    expect(optionsChoices().map((choice) => choice.textContent?.trim())).toEqual([
      'Custom',
      'Alphabetical',
      'Recently accessed',
    ]);
    cancelOptionsDialog();
    harness.detectChanges();

    chooseSidebarSort('favorites', 'alphabetical');
    expect(
      [...page().querySelectorAll('[data-section="favorites"] a')].map((link) =>
        link.textContent?.trim(),
      ),
    ).toEqual(['Garden', 'Studio']);
  });

  it('pins Dashboard first, outside the reorderable list', async () => {
    await openHome();

    const links = [...page().querySelectorAll<HTMLAnchorElement>('.sidebar nav a')];
    expect(links[0].textContent?.trim()).toBe('Dashboard');
    expect(links[0].getAttribute('href')).toBe('/dashboard');
    expect(links[0].closest('[data-section]')).toBeNull();
    expect(links[0].closest('.nav-row')?.querySelector('.drag-handle')).toBeNull();
  });

  it('lists every favorite project in the sidebar, with no View all link', async () => {
    const additionalFavorites = [4, 5].map((id) => ({
      ...FAVORITE,
      id,
      name: `Project ${id}`,
      sortOrder: id,
    }));
    await openHome('/home', [INBOX, FAVORITE, FAVORITE_TWO, ...additionalFavorites]);

    // The list scrolls inside the sidebar when they don't all fit, instead of cutting off at three.
    expect(page().querySelectorAll('[data-section="favorites"] .favorite')).toHaveLength(4);
    expect(el('.view-all')).toBeNull();
  });

  it('leaves Today, Upcoming, Overdue, and Completed to the Dashboard, not the sidebar', async () => {
    await openHome();

    for (const name of ['Today', 'Upcoming', 'Overdue', 'Completed']) {
      expect(navLink(name)).toBeUndefined();
    }
    expect(el('.focus-trigger')).toBeNull();
  });

  it('reorders items in Custom mode and disables reordering in other modes', async () => {
    await openHome('/home', [INBOX, FAVORITE, FAVORITE_TWO]);
    openMore();

    const namesIn = (section: string) =>
      [
        ...(section === 'filters'
          ? document.querySelectorAll<HTMLAnchorElement>(
              `.cdk-overlay-container [data-section="${section}"] a`,
            )
          : page().querySelectorAll<HTMLAnchorElement>(`[data-section="${section}"] a`)),
      ].map((link) => link.textContent?.trim());
    const reorder = (section: string, previousIndex: number, currentIndex: number) => {
      const dropList = harness.fixture.debugElement
        .queryAll(By.directive(CdkDropList))
        .find((list) => list.nativeElement.dataset.section === section)!;
      dropList.triggerEventHandler('cdkDropListDropped', { previousIndex, currentIndex });
      harness.detectChanges();
    };

    expect(page().querySelector('[data-section="main"] .drag-handle')).toBeTruthy();
    reorder('main', 0, 1);
    const filterItems = () => [
      ...document.querySelectorAll<HTMLAnchorElement>('.cdk-overlay-container .more-item'),
    ];
    filterItems()[2].dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowUp', altKey: true, bubbles: true }),
    );
    harness.detectChanges();
    filterItems()[1].dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowUp', altKey: true, bubbles: true }),
    );
    harness.detectChanges();
    reorder('favorites', 0, 1);
    expect(namesIn('main')).toEqual(['Tasks', 'Inbox', 'Projects']);
    expect(namesIn('filters')).toEqual(['Statuses', 'Priorities', 'Labels']);
    expect(namesIn('favorites')).toEqual(['Garden', 'Studio']);

    chooseSidebarSort('favorites', 'alphabetical');
    expect(namesIn('favorites')).toEqual(['Garden', 'Studio']);
    expect(page().querySelector('[data-section="favorites"] .drag-handle')).toBeNull();
    reorder('favorites', 0, 1);
    expect(namesIn('favorites')).toEqual(['Garden', 'Studio']);

    chooseSidebarSort('favorites', 'custom');
    expect(namesIn('favorites')).toEqual(['Garden', 'Studio']);
  });

  it('opens the More destinations in a dropdown menu', async () => {
    await openHome();

    const more = el<HTMLButtonElement>('.more-toggle')!;
    expect(more.getAttribute('aria-expanded')).toBe('false');
    expect(navLink('Priorities')).toBeUndefined();

    openMore();
    expect(more.getAttribute('aria-expanded')).toBe('true');
    expect(navLink('Priorities')).toBeTruthy();

    openMore();
    expect(navLink('Priorities')).toBeUndefined();
  });

  it('opens a project menu when a favorite project is right-clicked', async () => {
    await openHome('/home', [INBOX, FAVORITE]);

    navLink('Studio')!.dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 20, clientY: 20 }),
    );
    harness.detectChanges();

    const items = [...document.querySelectorAll('.cdk-overlay-container .project-menu .item')];
    expect(items.map((item) => item.textContent?.trim())).toEqual([
      'Edit',
      'Set as default project',
      'Remove from favorites',
      'Archive',
    ]);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  });

  it('collapses Favorite projects', async () => {
    await openHome('/home', [INBOX, FAVORITE]);

    const toggle = el<HTMLButtonElement>('.section-heading .group-toggle')!;
    toggle.click();
    harness.detectChanges();

    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(navLink('Studio')).toBeUndefined();
    expect(navLink('Inbox')).toBeTruthy();
  });

  it('sorts recently accessed favorites first', async () => {
    await openHome('/home', [INBOX, FAVORITE, FAVORITE_TWO]);
    const sidebarState = TestBed.inject(NavigationSidebarState);
    sidebarState.markAccessed('favorites:2');
    sidebarState.markAccessed('favorites:3');

    chooseSidebarSort('favorites', 'recently-accessed');

    expect(
      [...page().querySelectorAll('[data-section="favorites"] a')].map((link) =>
        link.textContent?.trim(),
      ),
    ).toEqual(['Garden', 'Studio']);
  });

  it('shows Today tasks with the due-today filter', async () => {
    await openHome();
    await openSection('Today');

    expect(router.url).toBe('/home?tab=today&due=today');
    expect(el('#all-tasks-heading')?.textContent?.trim()).toBe('Today');
    expect(el('.description')?.textContent?.trim()).toContain('due today');
    const request = http.expectOne(
      (candidate) => candidate.url === TASKS_URL && candidate.params.has('dueFrom'),
    );
    expect(request.request.params.get('dueFrom')).toBe(request.request.params.get('dueTo'));
    expect(request.request.params.get('projectId')).toBeNull();
    request.flush([]);
  });

  it('opens the Completed log from Focus and requests completed tasks', async () => {
    await openHome();
    await openSection('Completed');

    expect(router.url).toBe('/home?tab=completed&taskView=list');
    expect(el('#all-tasks-heading')?.textContent?.trim()).toBe('Completed');
    expect(el('.description')?.textContent?.trim()).toContain('read-only history');
    const request = http.expectOne(
      (candidate) =>
        candidate.url === TASKS_URL &&
        candidate.params.get('status') === 'completed' &&
        candidate.params.get('page') === '1',
    );
    request.flush([]);
  });

  it('keeps the sidebar collapsed while changing Home sections', async () => {
    await openHome();
    el<HTMLButtonElement>('.collapse-toggle')!.click();
    await settle();

    await harness.navigateByUrl('/home?tab=tasks');
    const request = http.expectOne(
      (candidate) =>
        candidate.url === TASKS_URL &&
        candidate.params.get('status') === 'active' &&
        candidate.params.get('page') === '1',
    );
    request.flush([]);
    await settle();

    expect(el('app-navigation-sidebar nav')?.hasAttribute('hidden')).toBe(true);
    expect(el('button[aria-label="Expand sidebar"]')).toBeTruthy();
  });

  it('shows all overdue tasks from the sidebar', async () => {
    await openHome();
    await openSection('Overdue');

    expect(router.url).toBe('/home?tab=overdue&due=overdue');
    expect(el('.description')?.textContent?.trim()).toContain('due dates have passed');
    const request = http.expectOne(
      (candidate) => candidate.url === TASKS_URL && candidate.params.get('overdue') === 'true',
    );
    expect(request.request.params.has('dueFrom')).toBe(false);
    expect(request.request.params.has('dueTo')).toBe(false);
    request.flush([]);
  });

  it('opens Upcoming in list view and requests all active tasks', async () => {
    await openHome();
    await openSection('Upcoming');

    expect(router.url).toBe('/home?tab=upcoming&taskView=list&due=after-today');
    expect(el('#all-tasks-heading')?.textContent?.trim()).toBe('Upcoming');
    expect(el('.description')?.textContent?.trim()).toContain('due after today');
    const request = http.expectOne(
      (candidate) =>
        candidate.url === TASKS_URL &&
        candidate.params.get('status') === 'active' &&
        candidate.params.get('page') === '1' &&
        candidate.params.has('dueFrom'),
    );
    expect(request.request.params.get('dueFrom')).toBeTruthy();
    expect(request.request.params.has('dueTo')).toBe(false);
    expect(request.request.params.has('overdue')).toBe(false);
    expect(request.request.params.get('projectId')).toBeNull();
    request.flush([]);
    await settle();
    expect(el('app-timeline-view')).toBeNull();
    expect(el('app-view-switcher')).toBeTruthy();
  });

  it('opens favorite projects in the Tasks list with that project selected', async () => {
    await openHome('/home', [INBOX, FAVORITE]);
    navLink('Studio').click();
    await settle();

    expect(router.url).toBe('/home?tab=tasks&project=2');
    const request = http.expectOne(
      (candidate) =>
        candidate.url === TASKS_URL &&
        candidate.params.get('projectId') === '2' &&
        candidate.params.get('status') === 'active' &&
        candidate.params.get('page') === '1',
    );
    expect(el('#all-tasks-heading')?.textContent?.trim()).toBe('Studio');
    expect(el('.description')?.textContent?.trim()).toBe('Tasks in Studio.');
    request.flush([]);
  });

  it('links management pages from the sidebar and More menu, outside Settings', async () => {
    await openHome();
    openMore();
    expect(navLink('Priorities').getAttribute('href')).toBe('/priorities');
    expect(navLink('Labels').getAttribute('href')).toBe('/labels');
    expect(navLink('Statuses').getAttribute('href')).toBe('/statuses');
    expect(navLink('Archive').getAttribute('href')).toBe('/archive');
  });

  it('keeps the Dashboard as a separate signed-in route', () => {
    const shell = routes.find((route) => route.path === '' && route.children);
    const dashboard = shell?.children?.find((route) => route.path === 'dashboard');
    expect(dashboard?.loadComponent).toBeTypeOf('function');
    expect(dashboard?.redirectTo).toBeUndefined();
  });
});
