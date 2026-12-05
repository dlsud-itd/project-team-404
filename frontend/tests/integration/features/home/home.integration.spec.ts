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
import { apiProjects, task } from '../../../../src/app/features/home/testing/dashboard-fixture';
import { asApiTask } from '../../../../src/app/features/tasks/shared/testing/api-task';
import { environment } from '../../../../src/environments/environment';

const AUTH_API = `${environment.apiBaseUrl}/api/auth`;
const PROJECTS_API = `${environment.apiBaseUrl}/api/projects`;
const TASKS_API = `${environment.apiBaseUrl}/api/tasks`;
const LABELS_API = `${environment.apiBaseUrl}/api/labels`;
const TOKEN = 'session-token';
const USER = {
  id: 'user-1',
  username: 'james',
  email: 'james@example.com',
  timezone: 'Asia/Manila',
  inboxProjectId: 4,
};

describe('Home integration', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;
  let router: Router;

  const page = () => harness.routeNativeElement as HTMLElement;
  const link = (label: string) =>
    [...page().querySelectorAll<HTMLAnchorElement>('.sidebar a')].find(
      (item) => item.textContent?.trim() === label,
    )!;

  async function settle(): Promise<void> {
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  function answerCalendarTasks(): void {
    http
      .expectOne(
        (candidate) =>
          candidate.url === TASKS_API &&
          candidate.params.get('status') === 'all' &&
          !candidate.params.has('recurring'),
      )
      .flush([]);
  }

  function configure(): void {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideSessionRestore(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  }

  async function openHome(): Promise<void> {
    localStorage.setItem(TOKEN_STORAGE_KEY, TOKEN);
    configure();
    harness = await RouterTestingHarness.create();
    http.expectOne(`${AUTH_API}/me`).flush(USER);
    await harness.navigateByUrl('/home');
    await settle();
    http.expectOne(`${PROJECTS_API}?isArchived=false`).flush(apiProjects());
    http.expectOne(`${PROJECTS_API}?isArchived=true`).flush([]);
    http.expectOne(LABELS_API).flush([]);

    const inboxTask = task(10, 'Capture an idea', 4, 2, null);
    const request = http.expectOne(
      (candidate) =>
        candidate.url === TASKS_API &&
        candidate.params.get('projectId') === String(USER.inboxProjectId),
    );
    request.flush([asApiTask(inboxTask)]);
    answerCalendarTasks();
    await settle();
  }

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    try {
      // The list view also loads its Completed section; these specs leave it empty.
      http
        ?.match((r) => r.url === TASKS_API && r.params.get('status') === 'completed')
        .forEach((r) => !r.cancelled && r.flush([]));
      if (http) {
        answerDailyStreak(http);
        http.verify();
      }
    } finally {
      TestBed.resetTestingModule();
    }
  });

  it('redirects signed-out users from Home', async () => {
    configure();
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/home');
    await settle();

    expect(router.url).toBe('/login');
  });

  it('opens the Inbox and lists only tasks assigned to the Inbox project', async () => {
    await openHome();

    expect(page().querySelector('#all-tasks-heading')?.textContent?.trim()).toBe('Inbox');
    expect(
      [...page().querySelectorAll('.task .title')].map((title) => title.textContent?.trim()),
    ).toEqual(['Capture an idea']);
    expect(link('Inbox').getAttribute('aria-current')).toBe('page');
    expect(page().querySelector('[role="tablist"]')).toBeNull();
  });

  it('opens Today with the due-today filter across projects', async () => {
    await openHome();
    // Today opens from the Dashboard's card, which links here.
    await harness.navigateByUrl('/home?tab=today&due=today');
    await new Promise((resolve) => setTimeout(resolve, 300));
    await settle();

    expect(router.url).toBe('/home?tab=today&due=today');
    const request = http.expectOne(
      (candidate) => candidate.url === TASKS_API && candidate.params.get('dueFrom') !== null,
    );
    expect(request.request.params.get('dueFrom')).toBe(request.request.params.get('dueTo'));
    expect(request.request.params.has('projectId')).toBe(false);
    request.flush([]);
  });

  it('renders Favorite projects from the project list and links to a filtered task list', async () => {
    localStorage.setItem(TOKEN_STORAGE_KEY, TOKEN);
    configure();
    harness = await RouterTestingHarness.create();
    http.expectOne(`${AUTH_API}/me`).flush(USER);
    await harness.navigateByUrl('/home');
    await settle();
    http
      .expectOne(`${PROJECTS_API}?isArchived=false`)
      .flush(apiProjects().map((project) => ({ ...project, isFavorite: project.id === 1 })));
    http.expectOne(`${PROJECTS_API}?isArchived=true`).flush([]);
    http.expectOne(LABELS_API).flush([]);
    http
      .expectOne(
        (candidate) =>
          candidate.url === TASKS_API &&
          candidate.params.get('projectId') === String(USER.inboxProjectId) &&
          candidate.params.get('status') === 'active',
      )
      .flush([]);
    await settle();
    answerCalendarTasks();

    link('School').click();
    await settle();
    expect(router.url).toBe('/home?tab=tasks&project=1');
    const request = http.expectOne(
      (candidate) =>
        candidate.url === TASKS_API &&
        candidate.params.get('projectId') === '1' &&
        candidate.params.get('status') === 'active',
    );
    request.flush([]);
    expect(page().querySelector('#all-tasks-heading')?.textContent?.trim()).toBe('School');
  });
});
