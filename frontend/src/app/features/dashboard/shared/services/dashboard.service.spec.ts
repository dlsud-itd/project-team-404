import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../../environments/environment';
import { asApiTask } from '../../../tasks/shared/testing/api-task';
import type { Task } from '../../../tasks/shared/types/task.types';
import type { DashboardTaskList } from '../types/dashboard.types';
import { DASHBOARD_NOW, DashboardService, mapDashboardError } from './dashboard.service';

const URL = `${environment.apiBaseUrl}/api/dashboard`;
const STUDY: Task = {
  taskId: 1,
  projectId: 10,
  priorityId: 1,
  title: 'Study ILT Module 4',
  description: null,
  scheduledDate: null,
  dueDate: '2026-11-06',
  recurrence: 'none',
  recurrenceDays: [],
  recurrenceInterval: 1,
  recurrenceEndDate: null,
  completedAt: null,
  createdAt: '2026-09-01T00:00:00.000Z',
  updatedAt: '2026-09-01T00:00:00.000Z',
  sortOrder: 0,
  isRecurring: false,
  isArchived: false,
  labels: [],
};

describe('DashboardService', () => {
  let service: DashboardService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: DASHBOARD_NOW,
          useValue: () => new Date('2026-12-05T05:05:25.419Z'),
        },
      ],
    });
    service = TestBed.inject(DashboardService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  describe('currentUpcoming', () => {
    it('asks for the next 7 days by default and maps the tasks', () => {
      let result: DashboardTaskList | undefined;
      service.currentUpcoming().subscribe((list) => (result = list));

      const req = http.expectOne(`${URL}/current-upcoming-tasks?days=7`);
      expect(req.request.method).toBe('GET');
      req.flush({ tasks: [asApiTask(STUDY)] });

      // An older server sends no total, so the tasks it sent are all there are.
      expect(result).toEqual({ tasks: [STUDY], total: 1 });
    });

    it('keeps the full count a Sprint 5 server sends with its capped list', () => {
      let result: DashboardTaskList | undefined;
      service.currentUpcoming().subscribe((list) => (result = list));
      http
        .expectOne(`${URL}/current-upcoming-tasks?days=7`)
        .flush({ tasks: [asApiTask(STUDY)], total: 6 });
      expect(result).toEqual({ tasks: [STUDY], total: 6 });
    });

    it('sends the day count it is given', () => {
      service.currentUpcoming(14).subscribe();
      http.expectOne(`${URL}/current-upcoming-tasks?days=14`).flush({ tasks: [] });
    });

    it('keeps the day count within what the API accepts', () => {
      service.currentUpcoming(0).subscribe();
      http.expectOne(`${URL}/current-upcoming-tasks?days=1`).flush({ tasks: [] });

      service.currentUpcoming(90).subscribe();
      http.expectOne(`${URL}/current-upcoming-tasks?days=30`).flush({ tasks: [] });
    });

    it('passes errors through', () => {
      let failure: unknown;
      service.currentUpcoming().subscribe({ error: (error: unknown) => (failure = error) });

      http
        .expectOne(`${URL}/current-upcoming-tasks?days=7`)
        .flush({ error: 'boom' }, { status: 500, statusText: 'Server Error' });

      expect(failure).toBeInstanceOf(HttpErrorResponse);
    });
  });

  describe('overdue', () => {
    it('gets the overdue tasks and maps them', () => {
      let result: DashboardTaskList | undefined;
      service.overdue().subscribe((list) => (result = list));

      const req = http.expectOne(
        (request) =>
          request.url === `${URL}/overdue-tasks` &&
          request.params.get('asOf') === '2026-12-05T05:05:25.419Z',
      );
      expect(req.request.method).toBe('GET');
      req.flush({ tasks: [asApiTask(STUDY)], total: 4 });

      expect(result).toEqual({ tasks: [STUDY], total: 4 });
    });
  });

  describe('mapDashboardError', () => {
    it('tells the user when their session has ended', () => {
      const error = new HttpErrorResponse({ status: 401 });
      expect(mapDashboardError(error).message).toMatch(/session has ended/);
    });

    it('gives a generic message for anything else', () => {
      expect(mapDashboardError(new HttpErrorResponse({ status: 500 })).message).toMatch(
        /couldn't load/,
      );
      expect(mapDashboardError(new Error('offline')).message).toMatch(/couldn't load/);
    });
  });
});
