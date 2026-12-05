import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { DEFAULT_SETTINGS, type UserSettings } from '../types/user-settings.types';
import { SettingsService } from './settings.service';

const URL = `${environment.apiBaseUrl}/api/settings`;

const SETTINGS: UserSettings = {
  ...DEFAULT_SETTINGS,
  dashboardTaskLimit: 8,
  dashboardProjectLimit: 5,
  fontSize: 'large',
  fontFamily: 'serif',
  updatedAt: '2026-11-10T09:35:00.000Z',
};

describe('SettingsService', () => {
  let service: SettingsService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(SettingsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('gets the user’s settings', () => {
    let result: UserSettings | undefined;
    service.get().subscribe((settings) => (result = settings));

    const req = http.expectOne(URL);
    expect(req.request.method).toBe('GET');
    expect(req.request.body).toBeNull();
    req.flush(SETTINGS);
    expect(result).toEqual(SETTINGS);
  });

  it('patches only the given fields and returns every setting', () => {
    let result: UserSettings | undefined;
    service
      .update({
        todayTaskLimit: 1000,
        upcomingTaskLimit: 1000,
        overdueTaskLimit: 1000,
        listTaskLimit: 1000,
        tableTaskLimit: 1000,
        boardTaskLimit: 1000,
        timelineTaskLimit: 1000,
        fontSize: 'large',
        fontFamily: 'serif',
      })
      .subscribe((settings) => (result = settings));

    const req = http.expectOne(URL);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({
      todayTaskLimit: 1000,
      upcomingTaskLimit: 1000,
      overdueTaskLimit: 1000,
      listTaskLimit: 1000,
      tableTaskLimit: 1000,
      boardTaskLimit: 1000,
      timelineTaskLimit: 1000,
      fontSize: 'large',
      fontFamily: 'serif',
    });
    req.flush(SETTINGS);
    expect(result).toEqual(SETTINGS);
  });

  it('passes errors through', () => {
    let failure: unknown;
    service.update({ todayTaskLimit: 0 }).subscribe({ error: (e: unknown) => (failure = e) });
    http
      .expectOne(URL)
      .flush(
        { error: 'Task limit must be at least one' },
        { status: 400, statusText: 'Bad Request' },
      );
    expect(failure).toBeInstanceOf(HttpErrorResponse);
    expect((failure as HttpErrorResponse).status).toBe(400);
  });
});
