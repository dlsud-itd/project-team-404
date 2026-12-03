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
  upcomingTaskLimit: 4,
  overdueTaskLimit: 5,
  dashboardProjectLimit: 3,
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
  const tasks = () => el<HTMLInputElement>('#today-task-limit')!;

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

  it('shows split dashboard and all task-view limits without project-limit controls', () => {
    open();

    expect(text('h2')).toBe('Productivity');
    expect(text('label[for="today-task-limit"]')).toBe('Tasks shown in Today');
    expect(text('label[for="upcoming-task-limit"]')).toBe('Tasks shown in Upcoming');
    expect(text('label[for="overdue-task-limit"]')).toBe('Tasks shown in Overdue');
    expect(text('label[for="table-task-limit"]')).toBe('Tasks shown in the Table view');
    expect(tasks().type).toBe('number');
    expect(tasks().min).toBe('1');
    expect(tasks().hasAttribute('max')).toBe(false);
    expect(tasks().value).toBe('3');
    expect(el('#dashboard-project-limit')).toBeNull();
    expect(el('#default-project')).toBeNull();
    expect(tasks().getAttribute('aria-describedby')).toBe(
      'today-task-limit-hint today-task-limit-error',
    );
    expect(text('#today-task-limit-hint')).not.toMatch(/1\s*[–-]\s*\d|default/i);
    expect(el('#dashboard-task-limit')).toBeNull();
  });

  it('lets the user configure Vacation Mode and weekly days off', () => {
    open();
    const vacation = el<HTMLButtonElement>('#vacation-mode')!;
    const sunday = [...page.querySelectorAll<HTMLInputElement>('.days input')][6]!;

    expect(text('#vacation-mode-heading')).toBe('Vacation mode');
    expect(
      [...page.querySelectorAll('.productivity-section h3')].map((heading) =>
        heading.textContent?.trim(),
      ),
    ).toEqual(['Days off', 'Vacation mode']);
    expect(page.querySelectorAll('.productivity-section')).toHaveLength(2);
    expect(vacation.getAttribute('role')).toBe('switch');
    expect(vacation.getAttribute('aria-checked')).toBe('false');
    expect(
      [...page.querySelectorAll('.days label')].map((label) => label.textContent?.trim()),
    ).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
    vacation.click();
    render();
    expect(vacation.getAttribute('aria-checked')).toBe('true');
    sunday.click();
    render();
    button('Save').click();

    const req = http.expectOne(URL);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toMatchObject({
      vacationMode: true,
      daysOff: [7],
    });
    req.flush({ ...SAVED, vacationMode: true, daysOff: [7] });
    render();

    expect(TestBed.inject(SettingsStore).settings().vacationMode).toBe(true);
    expect(TestBed.inject(SettingsStore).settings().daysOff).toEqual([7]);
  });

  it('explains where dashboard and task-view limits apply', () => {
    open();
    expect(text('.note')).toContain('each Dashboard widget');
    expect(text('.limit-group:nth-of-type(2) .note')).toContain('Table');
  });

  it('steps a value with the − and + buttons, with no upper bound', () => {
    open({ ...SAVED, todayTaskLimit: 2 });

    button('Decrease tasks shown in today').click();
    render();
    expect(tasks().value).toBe('1');
    expect(button('Decrease tasks shown in today').disabled).toBe(true);

    button('Increase tasks shown in today').click();
    render();
    expect(tasks().value).toBe('2');
    expect(button('Increase tasks shown in today').disabled).toBe(false);
  });

  it('requires a whole number of at least one but allows values above 200', () => {
    open();
    const save = () => button('Save');

    type(tasks(), '0');
    expect(text('#today-task-limit-error')).toBe('Choose a number of at least 1.');
    expect(tasks().getAttribute('aria-invalid')).toBe('true');
    expect(save().disabled).toBe(true);

    type(tasks(), '');
    expect(text('#today-task-limit-error')).toBe('Enter a number.');

    type(tasks(), '2.5');
    expect(text('#today-task-limit-error')).toBe('Use a whole number.');

    type(tasks(), '1000');
    expect(text('#today-task-limit-error')).toBe('');
    expect(save().disabled).toBe(false);
  });

  it('keeps Save off until a value changes', () => {
    open();
    expect(button('Save').disabled).toBe(true);
    type(tasks(), '3');
    expect(button('Save').disabled).toBe(true);
  });

  it('saves the limits and confirms', () => {
    open();
    type(tasks(), '1000');
    el<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    render();

    const req = http.expectOne(URL);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({
      todayTaskLimit: 1000,
      upcomingTaskLimit: 4,
      overdueTaskLimit: 5,
      listTaskLimit: 50,
      tableTaskLimit: 50,
      boardTaskLimit: 20,
      timelineTaskLimit: 10,
      vacationMode: false,
      daysOff: [],
    });
    expect(button('Saving…').disabled).toBe(true);
    req.flush({ ...SAVED, todayTaskLimit: 1000 });
    render();

    expect(text('[role="status"]')).toBe('Productivity settings saved.');
    expect(TestBed.inject(SettingsStore).todayLimit()).toBe(1000);
    expect(TestBed.inject(SettingsStore).settings().dashboardProjectLimit).toBe(3);
    expect(button('Save').disabled).toBe(true);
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

  it('resets Productivity limits and preferences to the defaults', () => {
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
      boardTaskLimit: 20,
      timelineTaskLimit: 10,
      vacationMode: false,
      daysOff: [],
    });
    req.flush(DEFAULT_SETTINGS);
    render();

    expect(tasks().value).toBe('20');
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
