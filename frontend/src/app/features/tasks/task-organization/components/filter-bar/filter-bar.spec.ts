import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { environment } from '../../../../../../environments/environment';
import { BUILT_IN_PRIORITIES } from '../../../../settings/state/priorities.store';
import type { StatusSetting } from '../../../../settings/types/settings.types';
import type { Label } from '../../services/label.service';
import type { Project } from '../../../../projects/shared/types/project.types';
import { DEFAULT_TASK_QUERY, type TaskQuery } from '../../types/task-query.types';
import {
  cancelOptionsDialog,
  checkedChoices,
  chooseOption,
  optionsDialog,
  optionsDialogTitle,
  optionsInput,
  saveButton,
  saveOptionsDialog,
} from '../../../../../shared/testing/options-dialog';
import { TaskFilterBar } from './filter-bar';

const LABELS: Label[] = [
  { labelId: 4, name: 'Planning', color: '#54A6A1' },
  { labelId: 9, name: 'Study', color: null },
  { labelId: 12, name: 'Home', color: null },
];
const PROJECTS: Project[] = [
  {
    projectId: 2,
    name: 'Design',
    description: null,
    color: null,
    isInbox: false,
    isFavorite: false,
    isArchived: false,
    sortOrder: 1,
  },
  {
    projectId: 3,
    name: 'Home',
    description: null,
    color: null,
    isInbox: false,
    isFavorite: false,
    isArchived: false,
    sortOrder: 2,
  },
];
const STATUSES: StatusSetting[] = [
  {
    id: 21,
    name: 'Not started',
    color: null,
    category: 'todo',
    isDefault: true,
    taskCount: 0,
    sortOrder: 0,
    isArchived: false,
    archivedAt: null,
  },
  {
    id: 22,
    name: 'Review',
    color: null,
    category: 'in_progress',
    isDefault: false,
    taskCount: 0,
    sortOrder: 1,
    isArchived: false,
    archivedAt: null,
  },
];

describe('TaskFilterBar', () => {
  let fixture: ComponentFixture<TaskFilterBar>;
  let host: HTMLElement;
  let http: HttpTestingController;
  let changes: Partial<TaskQuery>[];
  let cleared: number;

  const trigger = () => host.querySelector<HTMLButtonElement>('.icon-trigger')!;
  const badge = () => host.querySelector('.icon-trigger-badge')?.textContent?.trim() ?? null;
  const dateInCurrentMonth = (day: number) => {
    const now = new Date();
    const pad = (value: number) => String(value).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(day)}`;
  };

  function render(query: Partial<TaskQuery> = {}): void {
    fixture.componentRef.setInput('query', { ...DEFAULT_TASK_QUERY, ...query });
    fixture.detectChanges();
  }

  /** Opens the dialog, answering the statuses it loads the first time. */
  function open(): void {
    trigger().click();
    fixture.detectChanges();
    http
      .match(`${environment.apiBaseUrl}/api/statuses?isArchived=false`)
      .forEach((request) => request.flush(STATUSES));
    fixture.detectChanges();
  }

  function choose(text: string, section: string): void {
    chooseOption(text, section);
    fixture.detectChanges();
  }

  function chooseCalendarDate(date: string): void {
    document.querySelector<HTMLButtonElement>(`[data-date="${date}"]`)!.click();
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(TaskFilterBar);
    host = fixture.nativeElement;
    http = TestBed.inject(HttpTestingController);
    fixture.componentRef.setInput('levels', BUILT_IN_PRIORITIES);
    fixture.componentRef.setInput('labels', LABELS);
    fixture.componentRef.setInput('projects', PROJECTS);
    changes = [];
    cleared = 0;
    fixture.componentInstance.changed.subscribe((change) => changes.push(change));
    fixture.componentInstance.cleared.subscribe(() => cleared++);
    render();
  });

  afterEach(() => {
    if (optionsDialog()) cancelOptionsDialog();
    http.verify();
  });

  it('is a filter icon with a count of the filters in effect', () => {
    expect(trigger().getAttribute('aria-label')).toBe('Filter tasks');
    expect(trigger().getAttribute('aria-haspopup')).toBe('dialog');
    expect(badge()).toBeNull();

    render({ priorities: ['high'], labelIds: [4], recurring: true });
    expect(trigger().getAttribute('aria-label')).toBe('Filter tasks, 3 applied');
    expect(trigger().classList).toContain('active');
    expect(badge()).toBe('3');
    expect(host.querySelector('[aria-live]')?.textContent?.trim()).toBe('3 filters applied');
  });

  it('opens a dialog of every filter, showing the filters in effect', () => {
    render({
      projectId: 2,
      priorities: ['high'],
      labelIds: [9],
      due: 'this-week',
      recurring: false,
    });
    open();

    expect(optionsDialogTitle()).toBe('Filter tasks');
    expect(checkedChoices('#task-filter-project')).toEqual(['Design']);
    expect(checkedChoices('#task-filter-priority')).toEqual(['High']);
    expect(checkedChoices('#task-filter-labels')).toEqual(['Study']);
    expect(checkedChoices('#task-filter-end-date')).toEqual(['This week']);
    expect(checkedChoices('#task-filter-start-date')).toEqual(['Any Date']);
    expect(checkedChoices('#task-filter-repeat')).toEqual(['One-time']);
    expect(checkedChoices('#task-filter-status')).toEqual([]);
  });

  it('applies every change at once on Save', () => {
    open();
    choose('High', '#task-filter-priority');
    choose('Low', '#task-filter-priority');
    choose('Planning', '#task-filter-labels');
    choose('Study', '#task-filter-labels');
    choose('All of these labels', '#task-filter-labels');
    choose('This week', '#task-filter-end-date');
    choose('Repeating', '#task-filter-repeat');
    choose('Review', '#task-filter-status');
    expect(changes).toEqual([]);

    saveOptionsDialog();
    fixture.detectChanges();

    expect(changes).toEqual([
      {
        projectId: null,
        projectIds: [],
        priorities: ['high', 'low'],
        labelIds: [4, 9],
        labelMatch: 'all',
        statusIds: [22],
        due: 'this-week',
        dueFrom: null,
        dueTo: null,
        recurring: true,
        status: 'all',
      },
    ]);
    expect(optionsDialog()).toBeNull();
  });

  it('selects one project or all projects from the filter dialog', () => {
    open();
    optionsInput('Home', '#task-filter-project')!.click();
    fixture.detectChanges();
    saveOptionsDialog();

    expect(changes).toEqual([
      expect.objectContaining({
        projectId: 3,
      }),
    ]);

    render({ projectId: 3 });
    open();
    optionsInput('All projects', '#task-filter-project')!.click();
    fixture.detectChanges();
    saveOptionsDialog();

    expect(cleared).toBe(1);
  });

  it('picks several projects at once, and All projects clears them', () => {
    open();
    optionsInput('Home', '#task-filter-project')!.click();
    optionsInput('Design', '#task-filter-project')!.click();
    fixture.detectChanges();
    expect(checkedChoices('#task-filter-project')).toEqual(['Design', 'Home']);
    saveOptionsDialog();

    expect(changes).toEqual([expect.objectContaining({ projectId: null, projectIds: [3, 2] })]);

    render({ projectIds: [3, 2] });
    open();
    expect(checkedChoices('#task-filter-project')).toEqual(['Design', 'Home']);
    optionsInput('All projects', '#task-filter-project')!.click();
    fixture.detectChanges();
    expect(checkedChoices('#task-filter-project')).toEqual(['All projects']);
    saveOptionsDialog();

    expect(cleared).toBe(1);
  });

  it('discards the changes on Cancel', () => {
    open();
    choose('High', '#task-filter-priority');
    cancelOptionsDialog();
    fixture.detectChanges();

    expect(changes).toEqual([]);
    expect(optionsDialog()).toBeNull();
  });

  it('offers Any / All matching once two labels are picked', () => {
    open();
    choose('Planning', '#task-filter-labels');
    expect(optionsInput('All of these labels')).toBeUndefined();

    choose('Home', '#task-filter-labels');
    expect(checkedChoices('#task-filter-labels')).toEqual([
      'Planning',
      'Home',
      'Any of these labels',
    ]);
  });

  it('offers Any Date or Custom date for Start Date and forces Custom Date for End Date', async () => {
    open();
    expect(checkedChoices('#task-filter-start-date')).toEqual(['Any Date']);
    expect(document.querySelector('#task-filter-due-start')).toBeNull();

    choose('Custom date', '#task-filter-start-date');
    await fixture.whenStable();
    const start = document.querySelector<HTMLInputElement>('#task-filter-due-start');
    expect(start).not.toBeNull();
    expect(document.activeElement).toBe(start);
    expect(
      document.querySelector('#task-filter-start-date app-date-picker')?.textContent,
    ).not.toContain('(optional)');

    const end = document.querySelector<HTMLInputElement>('#task-filter-due-to');
    expect(end).not.toBeNull();
    expect(
      document.querySelector('#task-filter-end-date app-date-picker')?.textContent,
    ).not.toContain('(optional)');
    expect(checkedChoices('#task-filter-end-date')).toEqual(['Custom date']);
    expect(optionsInput('Any Date', '#task-filter-end-date')!.disabled).toBe(true);
    expect(optionsInput('Today', '#task-filter-end-date')!.disabled).toBe(true);
    expect(optionsInput('Tomorrow', '#task-filter-end-date')!.disabled).toBe(true);
    expect(optionsInput('This week', '#task-filter-end-date')!.disabled).toBe(true);
    expect(optionsInput('Custom date', '#task-filter-end-date')!.disabled).toBe(false);

    choose('Any Date', '#task-filter-start-date');
    expect(optionsInput('Today', '#task-filter-end-date')!.disabled).toBe(false);
  });

  it('offers only the requested end-date presets', () => {
    open();
    expect(checkedChoices('#task-filter-end-date')).toEqual(['Any Date']);
    expect(optionsInput('Today', '#task-filter-end-date')).toBeDefined();
    expect(optionsInput('Tomorrow', '#task-filter-end-date')).toBeDefined();
    expect(optionsInput('This week', '#task-filter-end-date')).toBeDefined();
    expect(optionsInput('This month', '#task-filter-end-date')).toBeDefined();
    expect(optionsInput('This year', '#task-filter-end-date')).toBeDefined();
    expect(optionsInput('After today', '#task-filter-end-date')).toBeUndefined();
    expect(optionsInput('Overdue', '#task-filter-end-date')).toBeUndefined();
    expect(optionsInput('No date', '#task-filter-end-date')).toBeUndefined();
  });

  it('combines a selected start date with a custom end date', () => {
    open();
    choose('Custom date', '#task-filter-start-date');
    document.querySelector<HTMLButtonElement>('[aria-label="Choose custom start date"]')!.click();
    fixture.detectChanges();
    const startDate = dateInCurrentMonth(1);
    chooseCalendarDate(startDate);
    choose('Custom date', '#task-filter-end-date');
    const endDate = dateInCurrentMonth(5);
    document.querySelector<HTMLButtonElement>('[aria-label="Choose custom end date"]')!.click();
    fixture.detectChanges();
    chooseCalendarDate(endDate);

    saveOptionsDialog();

    expect(changes).toEqual([
      expect.objectContaining({ due: 'custom', dueFrom: startDate, dueTo: endDate }),
    ]);
  });

  it('turns Save off for a range that ends before it starts', () => {
    render({ due: 'custom', dueFrom: dateInCurrentMonth(20), dueTo: dateInCurrentMonth(10) });
    open();

    expect(saveButton()!.disabled).toBe(true);
    expect(optionsDialog()!.textContent).toContain('Start date must be on or before the end date.');
  });

  it('clears every filter with Clear all and Save', () => {
    render({ priorities: ['high'], recurring: true });
    open();
    const clearAll = [...optionsDialog()!.querySelectorAll<HTMLButtonElement>('button')].find(
      (button) => button.textContent?.trim() === 'Clear all',
    )!;
    clearAll.click();
    fixture.detectChanges();
    expect(checkedChoices('#task-filter-priority')).toEqual([]);

    saveOptionsDialog();
    expect(cleared).toBe(1);
    expect(changes).toEqual([]);
  });

  it('caps how many statuses can be picked', () => {
    render({ statusIds: Array.from({ length: 50 }, (_, index) => index + 100) });
    open();

    expect(optionsInput('Not started', '#task-filter-status')!.disabled).toBe(true);
    expect(optionsDialog()!.textContent).toContain('You can select up to 50 statuses.');
  });
});
