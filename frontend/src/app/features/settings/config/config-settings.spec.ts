import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { SettingsStore } from '../state/settings.store';
import { clearSettingsCache } from '../testing/settings-cache';
import { DEFAULT_SETTINGS, type UserSettings } from '../types/user-settings.types';
import { ConfigSettings } from './config-settings';

const URL = `${environment.apiBaseUrl}/api/settings`;
const SAVED: UserSettings = {
  ...DEFAULT_SETTINGS,
  dashboardTaskLimit: 8,
  todayTaskLimit: 3,
  upcomingTaskLimit: 3,
  overdueTaskLimit: 3,
  dashboardProjectLimit: 3,
  listTaskLimit: 15,
  tableTaskLimit: 15,
  boardTaskLimit: 15,
  timelineTaskLimit: 15,
};

describe('ConfigSettings', () => {
  let fixture: ComponentFixture<ConfigSettings>;
  let http: HttpTestingController;
  let page: HTMLElement;

  const el = <T extends HTMLElement>(selector: string) => page.querySelector<T>(selector);
  const text = (selector: string) => el(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const button = (label: string) =>
    [...page.querySelectorAll<HTMLButtonElement>('button')].find(
      (b) => b.textContent?.trim() === label || b.getAttribute('aria-label') === label,
    )!;
  const tasks = () => el<HTMLInputElement>('#dashboard-task-limit')!;
  const views = () => el<HTMLInputElement>('#view-task-limit')!;

  function render(): void {
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
  }

  function type(input: HTMLInputElement, value: string): void {
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    render();
  }

  function open(settings: UserSettings = SAVED): void {
    fixture = TestBed.createComponent(ConfigSettings);
    page = fixture.nativeElement;
    render();
    http.expectOne(URL).flush(settings);
    render();
  }

  beforeEach(async () => {
    clearSettingsCache();
    await TestBed.configureTestingModule({
      imports: [ConfigSettings],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    clearSettingsCache();
  });

  it('shows one number for the dashboard and one for the task views', () => {
    open();

    expect(text('h2')).toBe('Productivity');
    expect(page.querySelectorAll('input[type="number"]')).toHaveLength(2);
    expect(text('label[for="dashboard-task-limit"]')).toBe('Tasks per section');
    expect(text('#dashboard-task-limit-hint .visually-hidden')).toBe(
      'Applies to Today, Upcoming and Overdue.',
    );
    expect(text('label[for="view-task-limit"]')).toBe('Tasks per view');
    expect(text('#view-task-limit-hint .visually-hidden')).toBe(
      'Applies to List, Table, Board columns and Timeline.',
    );
    expect(tasks().type).toBe('number');
    expect(tasks().min).toBe('1');
    expect(tasks().hasAttribute('max')).toBe(false);
    expect(tasks().value).toBe('3');
    expect(views().value).toBe('15');
    expect(tasks().getAttribute('aria-describedby')).toBe(
      'dashboard-task-limit-hint dashboard-task-limit-error',
    );
    for (const gone of ['#today-task-limit', '#list-task-limit', '#dashboard-project-limit']) {
      expect(el(gone)).toBeNull();
    }
  });

  it('no longer offers Days off or Vacation mode, now that streaks are gone', () => {
    open();
    expect(el('#vacation-mode')).toBeNull();
    expect(el('.days')).toBeNull();
    expect(page.textContent).not.toMatch(/streak|vacation|days off/i);
  });

  it('explains where each number applies', () => {
    open();
    expect(text('.note')).toContain('each Dashboard widget');
    expect(text('.limit-group:nth-of-type(2) .note')).toContain('Show more');
    expect(
      [...page.querySelectorAll('.limit-group')].map((group) =>
        group.getAttribute('aria-labelledby'),
      ),
    ).toEqual(['dashboard-task-limit-title', 'view-task-limit-title']);
    expect(text('#dashboard-task-limit-title')).toBe('Dashboard');
    expect(text('#view-task-limit-title')).toBe('Task views');
  });

  it('steps a value with the − and + buttons, with no upper bound', () => {
    open({ ...SAVED, todayTaskLimit: 2, upcomingTaskLimit: 2, overdueTaskLimit: 2 });

    button('Decrease tasks per section').click();
    render();
    expect(tasks().value).toBe('1');
    expect(button('Decrease tasks per section').disabled).toBe(true);

    button('Increase tasks per section').click();
    render();
    expect(tasks().value).toBe('2');
    expect(button('Increase tasks per section').disabled).toBe(false);
  });

  it('requires a whole number of at least one but allows values above 200', () => {
    open();
    const save = () => button('Save');

    type(tasks(), '0');
    expect(text('#dashboard-task-limit-error')).toBe('Choose a number of at least 1.');
    expect(tasks().getAttribute('aria-invalid')).toBe('true');
    expect(save().disabled).toBe(true);

    type(tasks(), '');
    expect(text('#dashboard-task-limit-error')).toBe('Enter a number.');

    type(tasks(), '2.5');
    expect(text('#dashboard-task-limit-error')).toBe('Use a whole number.');

    type(tasks(), '1000');
    expect(text('#dashboard-task-limit-error')).toBe('');
    expect(save().disabled).toBe(false);
  });

  it('keeps Save off until a value changes', () => {
    open();
    expect(button('Save').disabled).toBe(true);
    type(tasks(), '3');
    expect(button('Save').disabled).toBe(true);
  });

  it('saves each number to every setting in its group', () => {
    open();
    type(tasks(), '7');
    type(views(), '25');
    el<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    render();

    const req = http.expectOne(URL);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({
      todayTaskLimit: 7,
      upcomingTaskLimit: 7,
      overdueTaskLimit: 7,
      listTaskLimit: 25,
      tableTaskLimit: 25,
      boardTaskLimit: 25,
      timelineTaskLimit: 25,
    });
    expect(button('Saving…').disabled).toBe(true);
    req.flush({ ...SAVED, ...req.request.body });
    render();

    expect(text('[role="status"]')).toBe('Productivity settings saved.');
    const store = TestBed.inject(SettingsStore);
    expect([store.todayLimit(), store.upcomingLimit(), store.overdueLimit()]).toEqual([7, 7, 7]);
    expect([
      store.listLimit(),
      store.tableLimit(),
      store.boardLimit(),
      store.timelineLimit(),
    ]).toEqual([25, 25, 25, 25]);
    expect(store.settings().dashboardProjectLimit).toBe(3);
    expect(button('Save').disabled).toBe(true);
  });

  it('shows the first value when older saves differ, and evens them out on the next save', () => {
    open({ ...SAVED, todayTaskLimit: 3, upcomingTaskLimit: 4, overdueTaskLimit: 5 });
    expect(tasks().value).toBe('3');
    // Opening alone changes nothing.
    expect(button('Save').disabled).toBe(true);

    // Stepping away and back to 3 still saves 3 to all three.
    button('Increase tasks per section').click();
    button('Decrease tasks per section').click();
    render();
    expect(button('Save').disabled).toBe(false);
    button('Save').click();
    const req = http.expectOne(URL);
    expect(req.request.body).toMatchObject({
      todayTaskLimit: 3,
      upcomingTaskLimit: 3,
      overdueTaskLimit: 3,
    });
    req.flush({ ...SAVED, ...req.request.body });
    render();
  });

  it('shows an error and keeps the edit when saving fails', () => {
    open();
    type(tasks(), '12');
    button('Save').click();
    http.expectOne(URL).flush(null, { status: 500, statusText: 'Server Error' });
    render();

    expect(text('[role="alert"]')).toBe(
      "Couldn't save your productivity settings. Please try again.",
    );
    expect(tasks().value).toBe('12');
    expect(TestBed.inject(SettingsStore).todayLimit()).toBe(3);
  });

  it('resets to one default per group', () => {
    open();
    button('Reset to defaults').click();

    const req = http.expectOne(URL);
    expect(req.request.method).toBe('PATCH');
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
    req.flush({ ...DEFAULT_SETTINGS, ...req.request.body });
    render();

    expect(tasks().value).toBe('20');
    expect(views().value).toBe('50');
    expect(text('[role="status"]')).toBe('Productivity settings reset to the defaults.');
    expect(button('Reset to defaults').disabled).toBe(true);
  });

  it('offers a retry and disables saving when the settings fail to load', () => {
    fixture = TestBed.createComponent(ConfigSettings);
    page = fixture.nativeElement;
    render();
    http.expectOne(URL).flush(null, { status: 404, statusText: 'Not Found' });
    render();

    expect(text('[role="alert"]')).toContain("Couldn't load your settings.");
    type(tasks(), '9');
    expect(button('Save').disabled).toBe(true);
    expect(button('Reset to defaults').disabled).toBe(true);

    button('Try again').click();
    http.expectOne(URL).flush(SAVED);
    render();
    expect(el('[role="alert"]')).toBeNull();
    expect(button('Save').disabled).toBe(false);
  });
});
