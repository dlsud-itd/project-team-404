import { answerDailyStreak } from '../../helpers';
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
import { providePriorityLevels } from '../../../../src/app/features/settings/state/priorities.store';
import {
  FONT_FAMILY_PROPERTY,
  FONT_SIZE_PROPERTY,
  SETTINGS_CACHE_KEY,
  provideUserSettings,
} from '../../../../src/app/features/settings/state/settings.store';
import {
  DEFAULT_SETTINGS,
  FONT_FAMILIES,
} from '../../../../src/app/features/settings/types/user-settings.types';
import { environment } from '../../../../src/environments/environment';

/**
 * Settings > Productivity and Settings > Preferences frontend integration tests.
 *
 * The app runs through its real app shell, /login, /settings/config, /settings/preferences,
 * /dashboard redirect and /home routes behind authGuard, with the real SettingsService,
 * SettingsStore, SessionService, Home page, and authInterceptor. providePriorityLevels() and
 * provideUserSettings() are registered as in app.config.ts, so signing in loads the user's
 * settings and applies the font to <html>.
 *
 * Only the network is faked. Bodies follow the backend's user-settings and project models and
 * the validate-request middleware's 400 body.
 */

const API = `${environment.apiBaseUrl}/api`;
const AUTH_API = `${API}/auth`;
const SETTINGS_API = `${API}/settings`;
const PRIORITIES_API = `${API}/priorities`;
const PROJECTS_API = `${API}/projects`;
const TASKS_API = `${API}/tasks`;
const LABELS_API = `${API}/labels`;
const CURRENT_API = `${API}/dashboard/current-upcoming-tasks`;
const OVERDUE_API = `${API}/dashboard/overdue-tasks`;
const TOKEN = 'session-token';
const PASSWORD = 'password123';

const USER = {
  id: 'user-1',
  username: 'james',
  email: 'james@example.com',
  timezone: 'Asia/Manila',
  inboxProjectId: 1,
};

/** 10:00 on Saturday 14 November 2026 in Manila. */
const NOW = '2026-11-14T02:00:00.000Z';
const STAMPS = { createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-11-01T00:00:00.000Z' };

type ApiSettings = {
  userId: string;
  dashboardTaskLimit: number;
  dashboardProjectLimit: number;
  todayTaskLimit: number;
  upcomingTaskLimit: number;
  overdueTaskLimit: number;
  listTaskLimit: number;
  tableTaskLimit: number;
  boardTaskLimit: number;
  timelineTaskLimit: number;
  fontSize: string;
  fontFamily: string;
  theme: typeof DEFAULT_SETTINGS.theme;
  vacationMode: boolean;
  daysOff: number[];
  defaultProjectId: number | null;
  dashboardProjectSort: typeof DEFAULT_SETTINGS.dashboardProjectSort;
  createdAt: string;
  updatedAt: string;
};

/** GET/PATCH /api/settings as toUserSettingsModel sends it; the defaults unless overridden. */
function settings(overrides: Partial<ApiSettings> = {}): ApiSettings {
  return {
    userId: USER.id,
    dashboardTaskLimit: 5,
    dashboardProjectLimit: 5,
    todayTaskLimit: DEFAULT_SETTINGS.todayTaskLimit,
    upcomingTaskLimit: DEFAULT_SETTINGS.upcomingTaskLimit,
    overdueTaskLimit: DEFAULT_SETTINGS.overdueTaskLimit,
    listTaskLimit: DEFAULT_SETTINGS.listTaskLimit,
    tableTaskLimit: DEFAULT_SETTINGS.tableTaskLimit,
    boardTaskLimit: DEFAULT_SETTINGS.boardTaskLimit,
    timelineTaskLimit: DEFAULT_SETTINGS.timelineTaskLimit,
    fontSize: 'medium',
    fontFamily: 'system',
    theme: DEFAULT_SETTINGS.theme,
    vacationMode: false,
    daysOff: [],
    defaultProjectId: null,
    dashboardProjectSort: DEFAULT_SETTINGS.dashboardProjectSort,
    ...STAMPS,
    ...overrides,
  };
}

const css = (family: string) => FONT_FAMILIES.find((option) => option.value === family)!.css;
const DEFAULT_LOOK = { size: '1', family: css('system') };
// A saved size other than Medium is ignored: the app always uses Medium.
const SAVED_SERIF = { size: '1', family: css('serif') };

const status = (code: number, statusText = 'Error') => ({ status: code, statusText });

describe('Settings integration (Productivity and Preferences + API)', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;
  let router: Router;

  const root = () => document.documentElement;
  const page = () => harness.fixture.nativeElement as HTMLElement;
  const el = <T extends HTMLElement>(selector: string) => page().querySelector(selector) as T;
  const all = (selector: string) => [...page().querySelectorAll<HTMLElement>(selector)];
  const clean = (value: string | null | undefined) => value?.trim().replace(/\s+/g, ' ') ?? '';
  const text = (selector: string) => clean(el(selector)?.textContent);
  const button = (label: string) =>
    all('button').find((candidate) => clean(candidate.textContent) === label) as
      HTMLButtonElement | undefined;

  /** The font size and family set on <html>. */
  function look(): { size: string; family: string } {
    return {
      size: root().style.getPropertyValue(FONT_SIZE_PROPERTY),
      family: root().style.getPropertyValue(FONT_FAMILY_PROPERTY),
    };
  }

  function cached(): Record<string, unknown> | null {
    const raw = localStorage.getItem(SETTINGS_CACHE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
  }

  async function settle(): Promise<void> {
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  function type(selector: string, value: string): void {
    const input = el<HTMLInputElement>(selector);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    harness.detectChanges();
  }

  async function press(target: HTMLElement | undefined): Promise<void> {
    expect(target, 'element to press').toBeTruthy();
    target!.click();
    await settle();
  }

  function expectAuthorized(req: TestRequest, method: string): TestRequest {
    expect(req.request.method).toBe(method);
    expect(req.request.headers.get('Authorization')).toBe(`Bearer ${TOKEN}`);
    return req;
  }

  function expectSettingsGet(): TestRequest {
    return expectAuthorized(
      http.expectOne((r) => r.url === SETTINGS_API && r.method === 'GET'),
      'GET',
    );
  }

  function expectSettingsPatch(): TestRequest {
    return expectAuthorized(
      http.expectOne((r) => r.url === SETTINGS_API && r.method === 'PATCH'),
      'PATCH',
    );
  }

  /** Signing in also loads the user's priority levels; they don't matter here. */
  function answerPriorities(): void {
    http.match(PRIORITIES_API).forEach((req) => req.flush([]));
  }

  async function createApp(): Promise<void> {
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
  }

  /** Signs in the way a page load does: a stored token that GET /api/auth/me accepts. */
  async function startSignedIn(saved: ApiSettings = settings()): Promise<void> {
    localStorage.setItem(TOKEN_STORAGE_KEY, TOKEN);
    await createApp();
    http.expectOne(`${AUTH_API}/me`).flush(USER);
    await settle();
    answerPriorities();
    expectSettingsGet().flush(saved);
    await settle();
  }

  /** Answers the Home page's project, label, and task requests. */
  function answerHome(): void {
    http.match((r) => r.url === PROJECTS_API && r.method === 'GET').forEach((r) => r.flush([]));
    http.match((r) => r.url === LABELS_API && r.method === 'GET').forEach((r) => r.flush([]));
    http.match((r) => r.url === TASKS_API && r.method === 'GET').forEach((r) => r.flush([]));
  }

  function answerDashboard(): void {
    http
      .match((r) => r.url.startsWith(CURRENT_API) && r.method === 'GET')
      .forEach((r) => r.flush({ tasks: [], total: 0 }));
    http
      .match((r) => r.url === OVERDUE_API && r.method === 'GET')
      .forEach((r) => r.flush({ tasks: [], total: 0 }));
    http.match((r) => r.url === PROJECTS_API && r.method === 'GET').forEach((r) => r.flush([]));
    http
      .match((r) => r.url === TASKS_API && r.method === 'GET' && r.params.get('status') === 'all')
      .forEach((r) => r.flush([]));
  }

  async function openHome(tab: 'today' | 'tasks' = 'today'): Promise<void> {
    await harness.navigateByUrl(`/home?tab=${tab}`);
    await settle();
    answerHome();
    await settle();
  }

  /** Answers the sidebar's projects and calendar tasks, which load beside every settings page. */
  function answerSidebar(): void {
    http.match((r) => r.url === PROJECTS_API && r.method === 'GET').forEach((r) => r.flush([]));
    http
      .match((r) => r.url === TASKS_API && r.method === 'GET' && r.params.get('status') === 'all')
      .forEach((r) => r.flush([]));
  }

  /** Opens a settings page; each one asks for fresh settings. */
  async function openSettings(path: 'config' | 'preferences', saved = settings()): Promise<void> {
    await harness.navigateByUrl(`/settings/${path}`);
    await settle();
    expectSettingsGet().flush(saved);
    answerSidebar();
    await settle();
  }

  /** The Productivity tab's two numbers: one for the dashboard, one for the task views. */
  function limitField(id: 'dashboard-task-limit' | 'view-task-limit'): HTMLInputElement {
    return el<HTMLInputElement>(`#${id}`);
  }

  function saveButton(): HTMLButtonElement {
    return el<HTMLButtonElement>('form button[type="submit"]');
  }

  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    root().style.removeProperty(FONT_SIZE_PROPERTY);
    root().style.removeProperty(FONT_FAMILY_PROPERTY);
    await TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideSessionRestore(),
        providePriorityLevels(),
        provideUserSettings(),
      ],
    }).compileComponents();
  });

  afterEach(() => {
    try {
      if (http) {
        answerDailyStreak(http);
        http.verify();
      }
    } finally {
      TestBed.resetTestingModule();
      localStorage.clear();
      root().style.removeProperty(FONT_SIZE_PROPERTY);
      root().style.removeProperty(FONT_FAMILY_PROPERTY);
    }
  });

  // Case 1
  describe('Applying the saved font', () => {
    // FE-SET-01
    it('applies the saved font to <html> after login, before Home finishes loading', async () => {
      await createApp();
      await harness.navigateByUrl('/login');
      await settle();
      expect(look()).toEqual(DEFAULT_LOOK);

      type('#identifier', USER.email);
      type('#password', PASSWORD);
      el<HTMLFormElement>('form').dispatchEvent(new Event('submit'));
      await settle();
      http.expectOne(`${AUTH_API}/login`).flush({ token: TOKEN, user: USER });
      await settle();
      answerPriorities();
      expect(router.url).toBe('/home');

      expectSettingsGet().flush(settings({ fontSize: 'large', fontFamily: 'serif' }));
      await settle();
      expect(look()).toEqual(SAVED_SERIF);
      expect(cached()).toEqual(expect.objectContaining({ fontSize: 'large', fontFamily: 'serif' }));

      expect(text('app-tasks-page [role="status"]')).toBe('Loading your tasks…');
      expect(look()).toEqual(SAVED_SERIF);
      answerHome();
      await settle();
      expect(look()).toEqual(SAVED_SERIF);
    });

    // FE-SET-01
    it('applies the cached font on reload before any request is answered, so nothing flashes', async () => {
      localStorage.setItem(TOKEN_STORAGE_KEY, TOKEN);
      localStorage.setItem(
        SETTINGS_CACHE_KEY,
        JSON.stringify({
          dashboardTaskLimit: 5,
          dashboardProjectLimit: 5,
          fontSize: 'large',
          fontFamily: 'serif',
          updatedAt: STAMPS.updatedAt,
        }),
      );

      await createApp();
      // GET /api/auth/me has not been answered yet.
      expect(look()).toEqual(SAVED_SERIF);

      http.expectOne(`${AUTH_API}/me`).flush(USER);
      await settle();
      answerPriorities();
      const req = expectSettingsGet();
      expect(look()).toEqual(SAVED_SERIF);
      req.flush(settings({ fontSize: 'large', fontFamily: 'serif' }));
      await settle();
      expect(look()).toEqual(SAVED_SERIF);
    });
  });

  // Case 2
  describe('Preferences', () => {
    function pickFamily(value: string): void {
      const select = el<HTMLSelectElement>('#font-family');
      select.value = value;
      select.dispatchEvent(new Event('change'));
      harness.detectChanges();
    }

    // FE-SET-02
    it('previews a new font on the page at once and saves it with PATCH', async () => {
      await startSignedIn();
      await openSettings('preferences');
      expect(look()).toEqual(DEFAULT_LOOK);

      pickFamily('serif');
      await settle();
      expect(el<HTMLElement>('.preview-text').style.fontFamily).toContain('Georgia');
      expect(look()).toEqual(SAVED_SERIF);
      expect(text('.unsaved')).toBe('Unsaved changes');
      http.expectNone((r) => r.method === 'PATCH');

      await press(saveButton());
      const req = expectSettingsPatch();
      expect(req.request.body).toEqual({
        fontSize: 'medium',
        fontFamily: 'serif',
        theme: DEFAULT_SETTINGS.theme,
      });
      req.flush(settings({ fontFamily: 'serif', updatedAt: NOW }));
      await settle();

      expect(text('.form-notice')).toBe('Preferences saved.');
      expect(el('.unsaved')).toBeNull();
      expect(look()).toEqual(SAVED_SERIF);
      expect(cached()).toEqual(
        expect.objectContaining({ fontSize: 'medium', fontFamily: 'serif' }),
      );
    });

    // FE-SET-02
    it('Cancel puts the saved font back without saving', async () => {
      const saved = settings({ fontSize: 'large', fontFamily: 'serif' });
      await startSignedIn(saved);
      await openSettings('preferences', saved);

      pickFamily('monospace');
      await settle();
      expect(look()).toEqual({ size: '1', family: css('monospace') });

      await press(button('Cancel'));
      expect(look()).toEqual(SAVED_SERIF);
      expect(el<HTMLSelectElement>('#font-family').value).toBe('serif');
      expect(text('#font-preview-caption')).toBe('Preview');
      expect(saveButton().disabled).toBe(true);
      http.expectNone((r) => r.method === 'PATCH');
    });
  });

  // Case 3
  describe('Config', () => {
    // FE-SET-03
    it('requires positive limits but allows values above 200', async () => {
      await startSignedIn();
      await openSettings('config');
      expect(limitField('dashboard-task-limit').value).toBe('20');

      type('#dashboard-task-limit', '0');
      await settle();
      expect(text('#dashboard-task-limit-error')).toBe('Choose a number of at least 1.');
      expect(limitField('dashboard-task-limit').getAttribute('aria-invalid')).toBe('true');
      expect(saveButton().disabled).toBe(true);

      type('#dashboard-task-limit', '1000');
      await settle();
      expect(text('#dashboard-task-limit-error')).toBe('');
      expect(saveButton().disabled).toBe(false);

      el<HTMLFormElement>('app-config-settings form').dispatchEvent(new Event('submit'));
      await settle();
      expectSettingsPatch().flush(
        settings({ todayTaskLimit: 1000, upcomingTaskLimit: 1000, overdueTaskLimit: 1000 }),
      );
      await settle();
    });

    // FE-SET-02, FE-SET-04
    it('saves 3 tasks with PATCH /settings', async () => {
      await startSignedIn();
      await openSettings('config');

      type('#dashboard-task-limit', '3');
      await settle();
      expect(saveButton().disabled).toBe(false);
      await press(saveButton());

      const req = expectSettingsPatch();
      // One number for the dashboard is saved to Today, Upcoming and Overdue alike; the
      // task-view number goes to every view.
      expect(req.request.body).toEqual({
        todayTaskLimit: 3,
        upcomingTaskLimit: 3,
        overdueTaskLimit: 3,
        listTaskLimit: 50,
        tableTaskLimit: 50,
        boardTaskLimit: 50,
        timelineTaskLimit: 50,
      });
      req.flush(settings({ ...req.request.body, updatedAt: NOW }));
      await settle();

      expect(text('.form-notice')).toBe('Productivity settings saved.');
      expect(limitField('dashboard-task-limit').value).toBe('3');
      expect(cached()).toEqual(
        expect.objectContaining({ todayTaskLimit: 3, dashboardProjectLimit: 5 }),
      );
    });
  });

  // Case 4
  describe('Home navigation', () => {
    it('opens the restored Dashboard route', async () => {
      await startSignedIn();
      await harness.navigateByUrl('/dashboard');
      await settle();
      answerDashboard();
      await settle();

      expect(router.url).toBe('/dashboard');
      expect(el('app-dashboard-overview')).toBeTruthy();
    });
  });

  // Case 5
  describe('Reset to defaults', () => {
    // FE-SET-02
    it('saves 5 and 5 straight away', async () => {
      const limited = settings({ dashboardTaskLimit: 3, dashboardProjectLimit: 4 });
      await startSignedIn(limited);
      await openSettings('config', limited);

      await press(button('Reset to defaults'));
      const req = expectSettingsPatch();
      expect(req.request.body).toEqual({
        dashboardTaskLimit: 5,
        todayTaskLimit: 20,
        upcomingTaskLimit: 20,
        overdueTaskLimit: 20,
        dashboardProjectLimit: 5,
        listTaskLimit: 50,
        tableTaskLimit: 50,
        boardTaskLimit: 50,
        timelineTaskLimit: 50,
        vacationMode: false,
        daysOff: [],
      });
      req.flush(settings({ ...req.request.body, updatedAt: NOW }));
      await settle();

      expect(text('.form-notice')).toBe('Productivity settings reset to the defaults.');
      expect(limitField('dashboard-task-limit').value).toBe('20');
      expect(button('Reset to defaults')?.disabled).toBe(true);
    });
  });

  // Case 6
  describe('Logging out', () => {
    // FE-SET-01
    it('clears the cached settings and the applied font', async () => {
      await startSignedIn(settings({ fontSize: 'large', fontFamily: 'serif' }));
      await openHome('tasks');
      expect(cached()).not.toBeNull();
      expect(look()).toEqual(SAVED_SERIF);

      await press(el('button.avatar'));
      await press(el('button.logout'));
      http.expectOne(`${AUTH_API}/logout`).flush(null);
      await settle();

      expect(router.url).toBe('/login');
      expect(localStorage.getItem(SETTINGS_CACHE_KEY)).toBeNull();
      expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
      expect(look()).toEqual(DEFAULT_LOOK);
    });
  });

  // Case 7
  describe('Failures', () => {
    // FE-SET-03, FE-SET-05
    it('shows the server message for a 400 and keeps the saved limits', async () => {
      await startSignedIn();
      await openSettings('config');

      type('#dashboard-task-limit', '7');
      await settle();
      await press(saveButton());
      expectSettingsPatch().flush(
        {
          error: 'Invalid settings update',
          details: [{ field: 'todayTaskLimit', message: 'Unexpected server rejection' }],
        },
        status(400, 'Bad Request'),
      );
      await settle();

      expect(text('app-config-settings p.alert[role="alert"]')).toBe(
        'Invalid settings update: Unexpected server rejection',
      );
      expect(el('.form-notice')).toBeNull();
      expect(cached()).toEqual(expect.objectContaining({ todayTaskLimit: 20 }));
      // The edit is kept so the user can correct it.
      expect(limitField('dashboard-task-limit').value).toBe('7');
    });

    // FE-SET-05
    it('shows Try again when loading the settings returns 500, and the retry loads them', async () => {
      localStorage.setItem(TOKEN_STORAGE_KEY, TOKEN);
      await createApp();
      http.expectOne(`${AUTH_API}/me`).flush(USER);
      await settle();
      answerPriorities();
      expectSettingsGet().flush({ error: 'Internal server error' }, status(500));
      await settle();

      await harness.navigateByUrl('/settings/preferences');
      await settle();
      expectSettingsGet().flush({ error: 'Internal server error' }, status(500));
      answerSidebar();
      await settle();

      expect(text('app-preferences-settings div.alert')).toBe(
        "Couldn't load your settings. Try again",
      );
      expect(saveButton().disabled).toBe(true);

      await press(button('Try again'));
      expectSettingsGet().flush(settings({ fontSize: 'large', fontFamily: 'serif' }));
      await settle();

      expect(el('app-preferences-settings div.alert')).toBeNull();
      expect(look()).toEqual(SAVED_SERIF);
    });

    // FE-SET-05
    it('sends the user to /login when saving returns 401', async () => {
      await startSignedIn();
      await openSettings('config');

      type('#dashboard-task-limit', '3');
      await settle();
      await press(saveButton());
      expectSettingsPatch().flush({ error: 'Unauthorized' }, status(401, 'Unauthorized'));
      await settle();

      expect(router.url).toBe('/login');
      expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
      expect(localStorage.getItem(SETTINGS_CACHE_KEY)).toBeNull();
    });
  });
});
