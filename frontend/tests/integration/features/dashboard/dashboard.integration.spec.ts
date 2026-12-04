import { answerDailyStreak } from '../../helpers';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../../../src/app/app.routes';
import { provideSessionRestore } from '../../../../src/app/features/auth/session/auth.guards';
import { authInterceptor } from '../../../../src/app/features/auth/session/auth.interceptor';
import { TOKEN_STORAGE_KEY } from '../../../../src/app/features/auth/session/token-storage.service';
import { DASHBOARD_NOW } from '../../../../src/app/features/dashboard/shared/services/dashboard.service';
import type { ApiTask } from '../../../../src/app/features/tasks/shared/types/task.types';
import { environment } from '../../../../src/environments/environment';

/**
 * Dashboard integration: the real /dashboard and /streak routes behind authGuard, with the user
 * signed in by restoring a stored token and answering GET /api/auth/me. Only the network and the
 * clock (DASHBOARD_NOW) are faked.
 */

const AUTH_API = `${environment.apiBaseUrl}/api/auth`;
const PROJECTS_API = `${environment.apiBaseUrl}/api/projects`;
const CURRENT_API = `${environment.apiBaseUrl}/api/dashboard/current-upcoming-tasks`;
const OVERDUE_API = `${environment.apiBaseUrl}/api/dashboard/overdue-tasks`;
const TOKEN = 'session-token';

const USER = {
  id: 'user-1',
  username: 'james',
  email: 'james@example.com',
  timezone: 'Asia/Manila',
  inboxProjectId: 1,
};

/**
 * 16:30 UTC on Friday 6 November 2026: already 00:30 on Saturday 7 November in Manila (UTC+8),
 * but still 6 November in London (UTC+0).
 */
const NEAR_MIDNIGHT = '2026-11-06T16:30:00.000Z';

/** A task as toTaskModel in backend/src/features/tasks/shared/models/task.model.ts sends it. */
function apiTask(id: number, title: string, overrides: Partial<ApiTask> = {}): ApiTask {
  return {
    id,
    projectId: 10,
    title,
    description: null,
    priority: 'low',
    scheduledDate: null,
    dueDate: null,
    recurrence: null,
    recurrenceDays: [],
    recurrenceEndDate: null,
    isDone: false,
    doneAt: null,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
    labels: [],
    ...overrides,
  };
}

describe('Dashboard and Streak page integration', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;
  let router: Router;
  let now: string;

  const page = () => harness.fixture.nativeElement as HTMLElement;
  const el = <T extends HTMLElement>(selector: string) => page().querySelector(selector) as T;
  const all = (selector: string) => [...page().querySelectorAll<HTMLElement>(selector)];

  async function settle(): Promise<void> {
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  /** Signs in the way a page load does: a stored token that GET /api/auth/me accepts. */
  async function startSignedIn(user: object = USER): Promise<void> {
    localStorage.setItem(TOKEN_STORAGE_KEY, TOKEN);
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
    http.expectOne(`${AUTH_API}/me`).flush(user);
  }

  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    now = NEAR_MIDNIGHT;
    await TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideSessionRestore(),
        { provide: DASHBOARD_NOW, useValue: () => new Date(now) },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    try {
      // The daily streak card has its own specs.
      http?.match(
        (r) =>
          r.url.endsWith('/api/dashboard/daily-streak') ||
          (r.url.endsWith('/api/tasks') && r.params.get('recurring') === 'true'),
      );
      if (http) {
        answerDailyStreak(http);
        http.verify();
      }
    } finally {
      TestBed.resetTestingModule();
    }
  });

  it('opens the Dashboard with Today, Overdue, Ongoing, Upcoming and Completed cards', async () => {
    await startSignedIn();
    await harness.navigateByUrl('/dashboard');
    await settle();

    // The cards are built from one list of every task; the sidebar calendar asks for it too.
    http.match((req) => req.url === PROJECTS_API).forEach((req) => req.flush([]));
    http
      .match((req) => req.url.endsWith('/api/tasks') && req.params.get('status') === 'all')
      .forEach((req) =>
        req.flush([
          apiTask(1, 'Due today', { dueDate: '2026-11-07' }),
          apiTask(2, 'Due tomorrow', { dueDate: '2026-11-08' }),
          apiTask(3, 'Past due', { dueDate: '2026-11-01' }),
        ]),
      );
    await settle();

    const titles = (key: string) =>
      all(`#dashboard-${key} .title`).map((title) => title.textContent?.trim());
    expect(all('.cards .card h2').map((h) => h.textContent?.trim())).toEqual([
      'Today',
      'Overdue',
      'Ongoing',
      'Upcoming',
      'Completed',
    ]);
    expect(titles('today')).toEqual(['Due today']);
    expect(titles('overdue')).toEqual(['Past due']);
    expect(titles('upcoming')).toEqual(['Due tomorrow']);
    http.expectNone(CURRENT_API);
    http.expectNone(OVERDUE_API);
    expect(el<HTMLAnchorElement>('.sidebar a[aria-current="page"]').textContent?.trim()).toBe(
      'Dashboard',
    );
  });

  it('shows 3 tasks a card, with View more opening the task list filtered to the card', async () => {
    await startSignedIn();
    await harness.navigateByUrl('/dashboard');
    await settle();

    http.match((req) => req.url === PROJECTS_API).forEach((req) => req.flush([]));
    http
      .match((req) => req.url.endsWith('/api/tasks') && req.params.get('status') === 'all')
      .forEach((req) =>
        req.flush(
          [1, 2, 3, 4, 5].map((id) => apiTask(id, `Due today ${id}`, { dueDate: '2026-11-07' })),
        ),
      );
    await settle();

    expect(all('#dashboard-today .row')).toHaveLength(3);
    const more = el<HTMLAnchorElement>('#dashboard-today a.more');
    expect(more.textContent?.trim()).toBe('View 2 more');
    expect(more.getAttribute('href')).toBe('/home?tab=today&due=today');
  });

  // Case 1
  describe('Access', () => {
    // FE-CUR-10
    it('sends a signed-out visitor to /login without asking for any tasks', async () => {
      http = TestBed.inject(HttpTestingController);
      router = TestBed.inject(Router);
      harness = await RouterTestingHarness.create();

      await harness.navigateByUrl('/streak');
      await settle();

      expect(router.url).toBe('/login');
      http.expectNone(CURRENT_API);
      http.expectNone(OVERDUE_API);
    });
  });
});
