import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { environment } from '../../../../../environments/environment';
import { SessionService } from '../../../auth/session/session.service';
import { ProjectsStore } from '../../../projects/shared/state/projects.store';
import { TasksStore } from '../../shared/state/tasks.store';
import type { Task } from '../../shared/types/task.types';
import { formatDate } from '../../task-scheduling/utils/date-format.util';
import { clearSettingsCache, seedSettings } from '../../../settings/testing/settings-cache';
import type { TableSort } from '../types/task-view.types';
import { TABLE_COLUMNS, TABLE_COLUMNS_KEY, loadTableColumns } from '../utils/table-columns.util';
import { TableColumnsMenu } from './components/table-columns-menu/table-columns-menu';
import { TableColumnsState } from './table-columns.state';
import { TableView } from './table-view';

const TASKS_URL = `${environment.apiBaseUrl}/api/tasks`;

const base: Task = {
  taskId: 1,
  projectId: 10,
  createdAt: '2026-10-02T18:00:00.000Z',
  updatedAt: '2026-10-02T19:45:00.000Z',
  priorityId: 1,
  title: 'Write chapter 1',
  description: null,
  scheduledDate: null,
  dueDate: null,
  recurrence: 'none',
  recurrenceDays: [],
  recurrenceEndDate: null,
  completedAt: null,
  sortOrder: 0,
  isRecurring: false,
  isArchived: false,
  labels: [],
};
const CHAPTER: Task = {
  ...base,
  scheduledDate: '2099-03-01',
  dueDate: '2099-03-02',
  labels: [
    { labelId: 4, name: 'School', color: '#2563EB' },
    { labelId: 5, name: 'Writing', color: null },
  ],
};
const LATE: Task = { ...base, taskId: 2, title: 'Late essay', dueDate: '2020-01-10' };
const DONE: Task = {
  ...base,
  taskId: 3,
  title: 'Proposal',
  completedAt: new Date().toISOString(),
};
/** A weekly repeat whose next occurrence is far ahead, so it can't be completed yet. */
const LATER_REPEAT: Task = {
  ...base,
  taskId: 4,
  title: 'Weekly review',
  dueDate: '2099-06-01',
  recurrence: 'weekly',
  recurrenceDays: [1],
  isRecurring: true,
};
const DEFAULT_SORT: TableSort = { orderBy: null, orderDirection: 'asc' };

describe('TableView', () => {
  let fixture: ComponentFixture<TableView>;
  let http: HttpTestingController;
  let router: Router;

  const host = () => fixture.nativeElement as HTMLElement;
  const headers = () => [...host().querySelectorAll<HTMLElement>('thead th')];
  const rows = () => [...host().querySelectorAll<HTMLTableRowElement>('tbody tr')];
  const cells = (row: HTMLTableRowElement) =>
    [...row.children].map((cell) => cell.textContent?.trim().replace(/\s+/g, ' '));
  const header = (label: string) => headers().find((h) => h.textContent?.trim() === label)!;
  const checkbox = (title: string) =>
    host().querySelector<HTMLInputElement>(`input[aria-label$="${title} complete"]`) ??
    host().querySelector<HTMLInputElement>(`input[aria-label$="${title} incomplete"]`)!;

  function render(tasks: Task[], sort: TableSort = DEFAULT_SORT): void {
    TestBed.inject(TasksStore).setTasks(10, tasks);
    fixture.componentRef.setInput('tasks', tasks);
    fixture.componentRef.setInput('sort', sort);
    fixture.detectChanges();
  }

  beforeEach(() => {
    clearSettingsCache();
    seedSettings({ tableTaskLimit: 50 });
    // Most tests read every column; the column tests below start from the defaults.
    localStorage.setItem(TABLE_COLUMNS_KEY, JSON.stringify(TABLE_COLUMNS.map((c) => c.key)));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: SessionService, useValue: { currentUser: () => ({ timezone: 'Asia/Manila' }) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    TestBed.inject(ProjectsStore).setProjects([
      {
        projectId: 10,
        name: 'Capstone',
        description: null,
        color: null,
        isInbox: false,
        isFavorite: false,
        isArchived: false,
        sortOrder: 0,
      },
    ]);
    fixture = TestBed.createComponent(TableView);
  });

  afterEach(() => {
    fixture.destroy();
    http.verify();
    clearSettingsCache();
    localStorage.removeItem(TABLE_COLUMNS_KEY);
  });

  describe('columns', () => {
    /** A new table that reads the saved columns again, like a new visit. */
    function fresh(): void {
      fixture.destroy();
      TestBed.inject(TableColumnsState).visible.set(loadTableColumns());
      fixture = TestBed.createComponent(TableView);
    }
    const menuItem = (label: string) =>
      [...document.querySelectorAll<HTMLButtonElement>('[role="menuitemcheckbox"]')].find((item) =>
        item.textContent?.trim().endsWith(label),
      )!;

    it('shows Title, Project, End date and Status by default', () => {
      localStorage.removeItem(TABLE_COLUMNS_KEY);
      fresh();
      render([CHAPTER]);

      expect(headers().map((h) => h.textContent?.trim())).toEqual([
        'Title',
        'Project',
        'End date',
        'Status',
      ]);
      expect(cells(rows()[0]).length).toBe(4);
    });

    it('turns a column on from the Columns menu and remembers it', () => {
      localStorage.removeItem(TABLE_COLUMNS_KEY);
      fresh();
      render([CHAPTER]);

      // The Columns button sits in the page's toolbar, beside the table.
      const menu = TestBed.createComponent(TableColumnsMenu);
      menu.detectChanges();
      (menu.nativeElement as HTMLElement)
        .querySelector<HTMLButtonElement>('.columns-trigger')!
        .click();
      menu.detectChanges();
      expect(menuItem('Title').getAttribute('aria-disabled')).toBe('true');
      menuItem('Priority').click();
      menu.detectChanges();
      fixture.detectChanges();

      expect(headers().map((h) => h.textContent?.trim())).toContain('Priority');
      menu.destroy();
      expect(JSON.parse(localStorage.getItem(TABLE_COLUMNS_KEY)!)).toContain('priority');
    });
  });

  describe('status', () => {
    it('changes the status from the Status cell', () => {
      render([
        { ...CHAPTER, statusId: 101, status: { id: 101, name: 'Not started', color: null } },
      ]);

      rows()[0].querySelector<HTMLButtonElement>('button.status')!.click();
      fixture.detectChanges();
      http
        .expectOne((req) => req.url.includes('/api/statuses'))
        .flush([
          {
            id: 101,
            name: 'Not started',
            color: null,
            category: 'todo',
            isDefault: true,
            sortOrder: 0,
            taskCount: 0,
            isArchived: false,
            archivedAt: null,
          },
          {
            id: 102,
            name: 'In progress',
            color: '#2563EB',
            category: 'in_progress',
            isDefault: true,
            sortOrder: 1,
            taskCount: 0,
            isArchived: false,
            archivedAt: null,
          },
        ]);
      fixture.detectChanges();

      const options = [...document.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')];
      expect(options.map((o) => o.textContent?.trim())).toEqual(['Not started', 'In progress']);
      expect(options[0].getAttribute('aria-checked')).toBe('true');
      options[1].click();

      const put = http.expectOne(`${TASKS_URL}/1`);
      expect(put.request.method).toBe('PUT');
      expect(put.request.body).toEqual(expect.objectContaining({ statusId: 102 }));
      put.flush({});
    });
  });

  it('has the columns in order, with sort buttons only where the API can sort', () => {
    render([CHAPTER]);

    expect(headers().map((h) => h.textContent?.trim())).toEqual([
      'Title',
      'Project',
      'Priority',
      'Labels',
      'Start date',
      'End date',
      'Recurrence',
      'Status',
    ]);
    expect(headers().map((h) => !!h.querySelector('button.sort'))).toEqual([
      true,
      false,
      true,
      false,
      true,
      true,
      false,
      false,
    ]);
  });

  it('shows one row per task, in the order given', () => {
    render([CHAPTER, LATE, DONE]);

    expect(rows()).toHaveLength(3);
    expect(cells(rows()[0]).slice(1)).toEqual([
      'Capstone',
      'High',
      'SchoolWriting',
      formatDate('2099-03-01'),
      formatDate('2099-03-02'),
      '—',
      'To do',
    ]);
    expect(rows()[0].querySelector('app-created-updated-timestamps')).toBeNull();
    expect(rows()[0].querySelector('.col-priority .priority')?.textContent?.trim()).toBe('High');
    expect(
      rows()[0].querySelector<HTMLElement>('.col-priority .priority-dot')?.style.background,
    ).toBe('rgb(216, 74, 74)');
    expect(
      [...rows()[0].querySelectorAll('.col-labels li')].map((li) => li.textContent?.trim()),
    ).toEqual(['School', 'Writing']);
    expect(checkbox('Write chapter 1').style.getPropertyValue('--priority-accent')).toBe('#D84A4A');
    expect(cells(rows()[1]).at(-1)).toBe('Overdue');
    expect(rows()[1].querySelector('.col-due')!.classList).toContain('overdue');
    expect(cells(rows()[2]).at(-1)).toBe('Done');
    expect(rows()[2].classList).toContain('done');
  });

  it('shows table rows in pages of 10', () => {
    const tasks = Array.from({ length: 15 }, (_, index) => ({
      ...base,
      taskId: index + 1,
      title: `Task ${index + 1}`,
    }));
    render(tasks);

    expect(rows()).toHaveLength(10);
    const next = host().querySelectorAll<HTMLButtonElement>('app-pager .arrow')[1];
    next.click();
    fixture.detectChanges();

    expect(rows()).toHaveLength(5);
    expect(rows()[0].textContent).toContain('Task 11');
  });

  it('describes a repeat', () => {
    render([LATER_REPEAT]);

    const row = rows()[0];
    expect(row.querySelector('.col-recurrence')?.textContent?.trim()).toBe('Every week on Mon');
    expect(row.querySelector('.col-streak')).toBeNull();
  });

  describe('sorting', () => {
    it('marks the sorted column and emits the next sort when a header is clicked', () => {
      const emitted: TableSort[] = [];
      fixture.componentInstance.sortChange.subscribe((sort) => emitted.push(sort));
      render([CHAPTER], { orderBy: 'dueDate', orderDirection: 'asc' });

      expect(header('End date').getAttribute('aria-sort')).toBe('ascending');
      expect(header('Title').getAttribute('aria-sort')).toBe('none');
      expect(header('Labels').hasAttribute('aria-sort')).toBe(false);
      expect(header('Priority').getAttribute('aria-sort')).toBe('none');

      header('End date').querySelector('button')!.click();
      header('Title').querySelector('button')!.click();
      header('Priority').querySelector('button')!.click();

      expect(emitted).toEqual([
        { orderBy: 'dueDate', orderDirection: 'desc' },
        { orderBy: 'title', orderDirection: 'asc' },
        { orderBy: 'priority', orderDirection: 'asc' },
      ]);
    });

    it('goes back to the default order from a descending column', () => {
      const emitted: TableSort[] = [];
      fixture.componentInstance.sortChange.subscribe((sort) => emitted.push(sort));
      render([CHAPTER], { orderBy: 'dueDate', orderDirection: 'desc' });

      expect(header('End date').getAttribute('aria-sort')).toBe('descending');
      const button = header('End date').querySelector('button')!;
      expect(button.getAttribute('aria-label')).toBe('Sort by End date: back to default order');

      button.click();

      expect(emitted).toEqual([DEFAULT_SORT]);
    });
  });

  describe('the title', () => {
    it('is plain text, and clicking the row does not navigate', () => {
      const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
      render([CHAPTER]);

      rows()[0].querySelector<HTMLElement>('.col-project')!.click();

      expect(navigate).not.toHaveBeenCalled();
      expect(rows()[0].querySelector('.title')?.tagName).toBe('SPAN');
    });

    it('does not open the task when its checkbox is clicked', () => {
      const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
      render([CHAPTER]);

      checkbox('Write chapter 1').click();
      http.expectOne(`${TASKS_URL}/1`).flush({ id: 1, isDone: true, doneAt: null, position: 0 });

      expect(navigate).not.toHaveBeenCalled();
    });
  });

  describe('completing', () => {
    it('marks a task complete and shows it done once saved', () => {
      render([CHAPTER]);

      checkbox('Write chapter 1').click();
      fixture.detectChanges();
      const req = http.expectOne(`${TASKS_URL}/1`);
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toMatchObject({ isDone: true });
      expect(checkbox('Write chapter 1').disabled).toBe(true);

      req.flush({ id: 1, isDone: true, doneAt: '2026-11-27T00:00:00Z', position: 0 });
      // The page passes the store's tasks back in; here the test does it.
      fixture.componentRef.setInput('tasks', TestBed.inject(TasksStore).tasks());
      fixture.detectChanges();

      expect(checkbox('Write chapter 1').checked).toBe(true);
      expect(checkbox('Write chapter 1').getAttribute('aria-label')).toBe(
        'Mark Write chapter 1 incomplete',
      );
      expect(cells(rows()[0]).at(-1)).toBe('Done');
    });

    it('reopens a completed task', () => {
      render([DONE]);

      checkbox('Proposal').click();

      const req = http.expectOne(`${TASKS_URL}/3`);
      expect(req.request.body).toMatchObject({ isDone: false });
      req.flush({ id: 3, isDone: false, doneAt: null, position: 0 });
    });

    it('unticks the box and says why when the save fails', () => {
      render([CHAPTER]);

      checkbox('Write chapter 1').click();
      http
        .expectOne(`${TASKS_URL}/1`)
        .flush({ message: 'Server down' }, { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      expect(checkbox('Write chapter 1').checked).toBe(false);
      expect(checkbox('Write chapter 1').disabled).toBe(false);
      expect(host().querySelector('[role="alert"]')?.textContent?.trim()).toBeTruthy();
    });

    it('disables the box for a repeat that is not due yet', () => {
      render([LATER_REPEAT]);

      const box = checkbox('Weekly review');
      expect(box.disabled).toBe(true);
      const note = rows()[0].querySelector('.not-due')!;
      expect(note.textContent?.trim()).toMatch(/^Available on Jun 1$/);
      expect(box.getAttribute('aria-describedby')).toBe(note.id);
    });
  });

  it('scrolls sideways inside a focusable region rather than widening the page', () => {
    render([CHAPTER]);

    const region = host().querySelector<HTMLElement>('.scroller')!;
    expect(region.getAttribute('role')).toBe('region');
    expect(region.getAttribute('tabindex')).toBe('0');
    expect(region.querySelector('table')).not.toBeNull();
  });
});
