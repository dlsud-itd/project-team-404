import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../../../../environments/environment';
import { authGuard } from '../../auth/session/auth.guards';
import { SessionService } from '../../auth/session/session.service';
import { DASHBOARD_ROUTES } from '../dashboard.routes';
import { DashboardPage } from './dashboard-page';

const URL = `${environment.apiBaseUrl}/api/dashboard/current-upcoming-tasks?days=7`;
const OVERDUE_URL = `${environment.apiBaseUrl}/api/dashboard/overdue-tasks`;
const PROJECTS_URL = `${environment.apiBaseUrl}/api/projects`;
const DAILY_STREAK_URL = `${environment.apiBaseUrl}/api/dashboard/daily-streak`;

describe('StreakPage', () => {
  let http: HttpTestingController;
  const user = signal<{ username: string; timezone: string } | null>(null);

  function setup(): void {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'streak', canActivate: [authGuard], loadChildren: () => DASHBOARD_ROUTES },
          { path: 'login', children: [] },
        ]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: SessionService,
          useValue: {
            currentUser: user,
            isAuthenticated: () => user() !== null,
            restore: () => Promise.resolve(),
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  }

  afterEach(() => {
    http.verify();
    user.set(null);
  });

  it('renders at /streak for a signed-in user with the daily streak, Current & Upcoming and Overdue sections', async () => {
    user.set({ username: 'james', timezone: 'Asia/Manila' });
    setup();
    const harness = await RouterTestingHarness.create();

    const page = await harness.navigateByUrl('/streak', DashboardPage);
    http.expectOne(URL).flush({ tasks: [] });
    http.expectOne(OVERDUE_URL).flush({ tasks: [] });
    http.expectOne(DAILY_STREAK_URL).flush({
      currentStreak: 4,
      longestStreak: 6,
      doneToday: true,
      days: [],
      timezone: 'Asia/Manila',
    });
    http.expectOne(`${PROJECTS_URL}?isArchived=false`).flush([]);
    http.expectOne(`${PROJECTS_URL}?isArchived=true`).flush([]);
    harness.detectChanges();

    const el = harness.routeNativeElement as HTMLElement;
    expect(page).toBeInstanceOf(DashboardPage);
    expect(el.querySelector('h1')?.textContent?.trim()).toBe('Streak');
    expect(el.querySelector('.greeting')).toBeNull();
    expect(el.querySelector('app-streak-pet h2')?.textContent?.trim()).toBe('Streak pet');
    expect(el.querySelector('app-current-upcoming-tasks h2')?.textContent?.trim()).toBe(
      'Current & Upcoming',
    );
    expect(el.querySelector('app-daily-streak-card h2')?.textContent?.trim()).toBe('Daily streak');
    expect(el.querySelector('app-daily-streak-card .count')?.textContent?.trim()).toBe('4 days');
    expect(el.querySelector('app-dashboard-streaks')).toBeNull();
    expect(el.querySelector('app-overdue-tasks h2')?.textContent).toContain('Overdue');
    expect(document.title).toBe('Streak · HabitFlow');
  });

  it('sends signed-out visitors to the login page', async () => {
    setup();
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/streak');

    expect(TestBed.inject(Router).url).toBe('/login');
  });
});
