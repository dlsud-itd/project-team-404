import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../../../environments/environment';
import { ToastService } from '../../../../shared/services/toast.service';
import { asApiTask } from '../../shared/testing/api-task';
import type { Task, TaskCompletion } from '../../shared/types/task.types';
import { TaskService } from '../../task-crud/services/task.service';
import { BoardControlsState } from './board-controls.state';
import { BoardView } from './board-view';
import { BoardControls } from './components/board-controls/board-controls';
import { apiBoard, boardTask } from './testing/board-fixtures';
import type { BoardColumnKey, BoardFilter } from './types/task-board.types';
import {
  TASK_MENU_LABELS,
  taskMenuItem,
  taskMenuLabels,
} from '../../shared/testing/task-actions-menu';

const BOARD_URL = `${environment.apiBaseUrl}/api/tasks/board`;
const STATUSES_URL = `${environment.apiBaseUrl}/api/statuses/reorder`;
const TASKS_URL = `${environment.apiBaseUrl}/api/tasks`;
const DEFAULT_STATUS_ID: Record<BoardColumnKey, number> = {
  todo: 101,
  inProgress: 102,
  done: 103,
};

const OUTLINE = boardTask(1, 'Outline');
const DRAFT = boardTask(2, 'Draft');
const REVIEW = boardTask(3, 'Review');
const DAILY = boardTask(4, 'Daily reading', { recurrence: 'daily', isRecurring: true });
const MULTI_LABEL = boardTask(5, 'Plan', {
  labels: [
    { labelId: 7, name: 'Study', color: '#2563EB' },
    { labelId: 8, name: 'Work', color: null },
  ],
});
const NO_LABEL = boardTask(6, 'Break');

describe('BoardView', () => {
  let fixture: ComponentFixture<BoardView>;
  let host: HTMLElement;
  // The Group by dropdown sits in the page's toolbar, sharing BoardControlsState with the board.
  let controls: ComponentFixture<BoardControls>;
  let controlsHost: HTMLElement;
  let http: HttpTestingController;
  let toasts: ToastService;

  const el = <T extends HTMLElement>(selector: string) => host.querySelector(selector) as T | null;
  const text = (selector: string) => el(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const column = (key: BoardColumnKey) => group(`status-${DEFAULT_STATUS_ID[key]}`);
  const group = (id: string) =>
    host.querySelector<HTMLElement>(`app-board-column .column[data-column="${id}"]`)!;
  const titles = (key: BoardColumnKey) =>
    [...column(key).querySelectorAll('.card-title')].map((n) => n.textContent?.trim());
  const groupedTitles = (id: string) =>
    [...group(id).querySelectorAll('.card-title')].map((n) => n.textContent?.trim());
  const isBoardGet = (url: string) => url === BOARD_URL;

  function render(
    filter: BoardFilter = {},
    filtersActive = false,
    projectId: number | null = 10,
  ): void {
    fixture.componentRef.setInput('projectId', projectId);
    fixture.componentRef.setInput('filter', filter);
    fixture.componentRef.setInput('filtersActive', filtersActive);
    fixture.detectChanges();
    showProject(projectId);
  }

  /** Points the toolbar's controls at the board's project, as the page does. */
  function showProject(projectId: number | null): void {
    controls.componentRef.setInput('projectId', projectId);
    controls.detectChanges();
  }

  function update(): void {
    controls.detectChanges();
    fixture.detectChanges();
  }

  /** Answers the board and details requests of one load. */
  function flushLoad(
    columns: Partial<Record<BoardColumnKey, Task[]>>,
    details?: Task[],
    statuses?: ReturnType<typeof apiBoard>['statuses'],
  ): void {
    const withStatus = (task: Task, column?: BoardColumnKey): Task => ({
      ...task,
      statusId:
        task.statusId ??
        (column
          ? DEFAULT_STATUS_ID[column]
          : task.completedAt
            ? DEFAULT_STATUS_ID.done
            : DEFAULT_STATUS_ID.todo),
    });
    const normalized = {
      todo: (columns.todo ?? []).map((task) => withStatus(task, 'todo')),
      inProgress: (columns.inProgress ?? []).map((task) => withStatus(task, 'inProgress')),
      done: (columns.done ?? []).map((task) => withStatus(task, 'done')),
    };
    const statusByTask = new Map(
      Object.entries(normalized).flatMap(([, tasks]) =>
        tasks.map((task) => [task.taskId, task.statusId] as const),
      ),
    );
    const all =
      details?.map((task) => ({
        ...task,
        statusId:
          task.statusId ??
          statusByTask.get(task.taskId) ??
          (task.completedAt ? DEFAULT_STATUS_ID.done : DEFAULT_STATUS_ID.todo),
      })) ?? Object.values(normalized).flat();
    http.expectOne((r) => isBoardGet(r.url)).flush(apiBoard(normalized, {}, statuses));
    http.expectOne((r) => r.url === TASKS_URL).flush(all.map(asApiTask));
    fixture.detectChanges();
  }

  /** Opens a card's Move menu and picks an item, e.g. "Move to Done". */
  /** Opens the card's task actions menu and picks a status under "Change status". */
  function moveWithMenu(taskId: number, statusName: string): void {
    host.querySelector<HTMLButtonElement>(`#board-card-${taskId}-move`)!.click();
    fixture.detectChanges();
    taskMenuItem('Change status')!.click();
    fixture.detectChanges();
    // The menu loads the statuses the first time it needs them.
    http
      .match((request) => request.url.endsWith('/api/statuses'))
      .forEach((request) => request.flush(apiBoard({}).statuses));
    fixture.detectChanges();
    taskMenuItem(statusName)!.click();
    fixture.detectChanges();
  }

  function chooseGroup(groupBy: string): void {
    controlsHost.querySelector<HTMLButtonElement>('#board-group-by')!.click();
    update();
    controlsHost
      .querySelector<HTMLInputElement>(`#board-group-by-options input[value="${groupBy}"]`)!
      .click();
    update();
  }

  function groupByLabel(): string {
    controls.detectChanges();
    return (
      controlsHost
        .querySelector('#board-group-by-value')
        ?.textContent?.replace(/\s+/g, ' ')
        .trim() ?? ''
    );
  }

  function groupByOptions(): string[] {
    const trigger = controlsHost.querySelector<HTMLButtonElement>('#board-group-by')!;
    trigger.click();
    controls.detectChanges();
    const options = [
      ...controlsHost.querySelectorAll<HTMLLabelElement>('#board-group-by-options .option'),
    ].map((option) => option.textContent?.trim() ?? '');
    trigger.click();
    controls.detectChanges();
    return options;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        BoardControlsState,
      ],
    });
    http = TestBed.inject(HttpTestingController);
    toasts = TestBed.inject(ToastService);
    fixture = TestBed.createComponent(BoardView);
    host = fixture.nativeElement;
    controls = TestBed.createComponent(BoardControls);
    controls.componentRef.setInput('projectId', 10);
    controlsHost = controls.nativeElement;
  });

  afterEach(() => {
    // Streak badges on repeating cards load their own streak; these specs do not check them.
    http.match((r) => r.url.endsWith('/streak')).forEach((r) => r.flush({}));
    controls.destroy();
    fixture.destroy();
    http.verify();
  });

  it('shows a placeholder, then the three columns with counts', () => {
    render();
    expect(el('.skeleton')?.getAttribute('aria-label')).toBe('Loading board');
    expect(groupByLabel()).toBe('Status');
    expect(groupByOptions()).toEqual(['Status', 'Priority', 'Labels']);

    flushLoad({ todo: [OUTLINE, DRAFT], done: [REVIEW] });

    expect(el('.skeleton')).toBeNull();
    expect(titles('todo')).toEqual(['Outline', 'Draft']);
    expect(titles('inProgress')).toEqual([]);
    expect(titles('done')).toEqual(['Review']);
    expect(text('.column[data-column="status-101"] .count')).toBe('2');
  });

  it('sends the filters with both requests', () => {
    render({ recurring: true }, true);
    http.expectOne(`${BOARD_URL}?projectId=10&recurring=true`).flush(apiBoard({ todo: [DAILY] }));
    http
      .expectOne(`${TASKS_URL}?projectId=10&status=all&pageSize=100&recurring=true&page=1`)
      .flush([asApiTask(DAILY)]);
    fixture.detectChanges();
    expect(text('.filter-note')).toContain('Filters are on');
  });

  it('sends selected configured statuses to the board and its task details request', () => {
    render({ statusIds: [101, 102] }, true);

    const boardRequest = http.expectOne((request) => request.url === BOARD_URL);
    expect(boardRequest.request.params.get('statusIds')).toBe('101,102');
    boardRequest.flush(apiBoard({ todo: [OUTLINE] }));

    const detailsRequest = http.expectOne((request) => request.url === TASKS_URL);
    expect(detailsRequest.request.params.get('statusIds')).toBe('101,102');
    detailsRequest.flush([asApiTask(OUTLINE)]);
  });

  it('reloads when given a new filter', () => {
    render();
    flushLoad({ todo: [OUTLINE] });

    fixture.componentRef.setInput('filter', { overdue: true });
    fixture.detectChanges();

    http.expectOne(`${BOARD_URL}?projectId=10&overdue=true`).flush(apiBoard({}));
    http.expectOne((r) => r.url === TASKS_URL).flush([]);
  });

  it('shows an error with a retry, and reports it', () => {
    const failures: unknown[] = [];
    fixture.componentInstance.loadFailed.subscribe((e) => failures.push(e));
    render();
    http.expectOne((r) => r.url === TASKS_URL).flush([]);
    http
      .expectOne((r) => isBoardGet(r.url))
      .flush({ error: 'Boom' }, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    expect(text('.load-error')).toContain("Couldn't load the board.");
    expect(failures.length).toBe(1);

    el<HTMLButtonElement>('.retry')!.click();
    flushLoad({ todo: [OUTLINE] });
    expect(el('.load-error')).toBeNull();
    expect(titles('todo')).toEqual(['Outline']);
  });

  it('offers to add a task to an empty project', () => {
    const asks: void[] = [];
    fixture.componentInstance.newTask.subscribe(() => asks.push(undefined));
    render();
    flushLoad({});

    expect(text('.empty-title')).toBe('No tasks here yet.');
    el<HTMLButtonElement>('.empty .action')!.click();
    expect(asks.length).toBe(1);
  });

  it('offers to clear filters that match nothing', () => {
    const clears: void[] = [];
    fixture.componentInstance.clearFilters.subscribe(() => clears.push(undefined));
    render({ overdue: true }, true);
    flushLoad({});

    expect(text('.empty-title')).toBe('No tasks match these filters.');
    el<HTMLButtonElement>('.empty .action')!.click();
    expect(clears.length).toBe(1);
  });

  it('moves a task into the selected configured status', () => {
    render();
    flushLoad({ todo: [OUTLINE, DRAFT], inProgress: [REVIEW] });

    moveWithMenu(2, 'In progress');

    const req = http.expectOne(`${TASKS_URL}/2`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ statusId: 102 });
    req.flush({
      id: 2,
      isDone: false,
      doneAt: null,
      position: 1,
      updatedAt: '2026-11-20T12:00:00.000Z',
      statusId: 102,
      status: { id: 102, name: 'In progress', color: null, category: 'in_progress' },
    });
    fixture.detectChanges();
    flushLoad({ todo: [OUTLINE], inProgress: [DRAFT, REVIEW] });

    expect(titles('todo')).toEqual(['Outline']);
    expect(titles('inProgress')).toEqual(['Draft', 'Review']);
    expect(text('.visually-hidden')).toBe('“Draft” moved to In progress.');
    expect(toasts.toasts()).toEqual([]);
  });

  it('creates a separate column for each configured status', () => {
    const customStatus = {
      id: 104,
      name: 'Waiting',
      color: '#54A6A1',
      category: 'in_progress' as const,
      isDefault: false,
      sortOrder: 3,
    };
    const waiting = boardTask(8, 'Blocked on review', { statusId: customStatus.id });
    render();
    flushLoad({ todo: [OUTLINE], inProgress: [waiting] }, undefined, [
      ...apiBoard({}).statuses,
      customStatus,
    ]);

    expect(groupedTitles('status-101')).toEqual(['Outline']);
    expect(groupedTitles('status-102')).toEqual([]);
    expect(groupedTitles('status-104')).toEqual(['Blocked on review']);
    expect(text('.column[data-column="status-104"] .name')).toContain('Waiting');
    expect(group('status-104').querySelector('.dot')).toBeTruthy();
  });

  it('keeps status position independent from the selected default and persists drag order', () => {
    const statuses = [
      { ...apiBoard({}).statuses[0], isDefault: false },
      apiBoard({}).statuses[1],
      apiBoard({}).statuses[2],
      {
        id: 104,
        name: 'Ready',
        color: null,
        category: 'todo' as const,
        isDefault: true,
        sortOrder: 3,
      },
    ];
    render();
    flushLoad({ todo: [OUTLINE] }, undefined, statuses);

    const orderedColumns = () =>
      [...host.querySelectorAll<HTMLElement>('app-board-column .column')].map((item) =>
        item.getAttribute('data-column'),
      );
    expect(orderedColumns()).toEqual(['status-101', 'status-102', 'status-103', 'status-104']);

    const sourceHeader = group('status-104').querySelector('.head')!;
    sourceHeader.dispatchEvent(new Event('dragstart', { bubbles: true, cancelable: true }));
    group('status-102').dispatchEvent(new Event('drop', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(orderedColumns()).toEqual(['status-101', 'status-104', 'status-102', 'status-103']);
    const request = http.expectOne(STATUSES_URL);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ statusIds: [101, 104, 102, 103] });
    request.flush(null);
  });

  it('announces completion and reloads recurring tasks into their next occurrence', () => {
    const completions: TaskCompletion[] = [];
    TestBed.inject(TaskService).completions.subscribe((completion) => completions.push(completion));
    render();
    flushLoad({ todo: [DAILY] });
    http.match((r) => r.url.endsWith('/streak')).forEach((r) => r.flush({}));
    moveWithMenu(4, 'Done');
    http.expectOne(`${TASKS_URL}/4`).flush({
      id: 4,
      isDone: true,
      doneAt: '2026-11-20T12:00:00.000Z',
      position: 1,
      updatedAt: '2026-11-20T12:00:00.000Z',
      statusId: 103,
      status: { id: 103, name: 'Done', color: null, category: 'complete' },
    });
    fixture.detectChanges();
    expect(completions).toEqual([
      {
        taskId: 4,
        completedAt: '2026-11-20T12:00:00.000Z',
        statusId: 103,
        status: { id: 103, name: 'Done', color: null, category: 'complete' },
      },
    ]);

    const next = boardTask(5, 'Daily reading', {
      recurrence: 'daily',
      isRecurring: true,
      statusId: 101,
    });
    flushLoad({ todo: [next], done: [DAILY] });
    http.match((r) => r.url.endsWith('/streak')).forEach((r) => r.flush({}));

    expect(titles('todo')).toEqual(['Daily reading']);
    expect(titles('done')).toEqual(['Daily reading']);
  });

  it('announces reopening a completed task in its default status', () => {
    const completions: TaskCompletion[] = [];
    TestBed.inject(TaskService).completions.subscribe((completion) => completions.push(completion));
    render();
    flushLoad({ done: [REVIEW] });
    moveWithMenu(3, 'Not started');
    http.expectOne(`${TASKS_URL}/3`).flush({
      id: 3,
      isDone: false,
      doneAt: null,
      position: 1,
      updatedAt: '2026-11-20T12:00:00.000Z',
      statusId: 101,
      status: { id: 101, name: 'Not started', color: null, category: 'todo' },
    });
    fixture.detectChanges();
    expect(completions).toEqual([
      {
        taskId: 3,
        completedAt: null,
        statusId: 101,
        status: { id: 101, name: 'Not started', color: null, category: 'todo' },
      },
    ]);
    flushLoad({ todo: [REVIEW] });
    expect(titles('todo')).toEqual(['Review']);
  });

  it('groups by priority and project without losing tasks', () => {
    const designTask = boardTask(7, 'Design mockup', { projectId: 12, priorityId: 2 });
    render({}, false, null);
    expect(groupByOptions()).toContain('Project');
    flushLoad({ todo: [OUTLINE, designTask] });

    chooseGroup('priority');
    expect(groupedTitles('priority-3')).toEqual(['Outline']);
    expect(groupedTitles('priority-2')).toEqual(['Design mockup']);

    chooseGroup('project');
    expect(groupedTitles('project-10')).toEqual(['Outline']);
    expect(groupedTitles('project-12')).toEqual(['Design mockup']);

    chooseGroup('status');
    expect(titles('todo')).toEqual(['Outline', 'Design mockup']);
  });

  it('resets Project grouping when switching from all projects to one project', () => {
    render({}, false, null);
    flushLoad({ todo: [OUTLINE] });
    chooseGroup('project');
    expect(groupByLabel()).toBe('Project');

    fixture.componentRef.setInput('projectId', 10);
    fixture.detectChanges();
    showProject(10);

    expect(groupByOptions()).not.toContain('Project');
    expect(groupByLabel()).toBe('Status');

    http
      .expectOne((request) => request.url.startsWith(BOARD_URL))
      .flush(apiBoard({ todo: [OUTLINE] }));
    http.expectOne((request) => request.url.startsWith(TASKS_URL)).flush([asApiTask(OUTLINE)]);
    fixture.detectChanges();
    expect(el('.board')?.getAttribute('data-group-by')).toBe('status');
  });

  it('duplicates multi-label tasks, keeps unlabelled tasks in No label and lets cards regroup', () => {
    render();
    flushLoad({ todo: [MULTI_LABEL, NO_LABEL] });

    chooseGroup('label');

    expect(groupedTitles('label-7')).toEqual(['Plan']);
    expect(groupedTitles('label-8')).toEqual(['Plan']);
    expect(groupedTitles('label-none')).toEqual(['Break']);
    // Label columns take drops: dragging a card to another label relabels it.
    expect(group('label-7').querySelector('.list')?.classList).not.toContain(
      'cdk-drop-list-disabled',
    );

    host.querySelector<HTMLButtonElement>('#board-card-5-move')!.click();
    fixture.detectChanges();
    expect(taskMenuLabels()).toEqual(TASK_MENU_LABELS);
  });

  it('can archive completed tasks beyond the status board display cap', () => {
    const olderDone = boardTask(9, 'Older completed task', {
      completedAt: '2026-01-01T10:00:00.000Z',
    });
    render();
    flushLoad({ done: [REVIEW] }, [REVIEW, olderDone]);
    chooseGroup('priority');

    expect(groupedTitles('priority-3')).toContain('Older completed task');
    host.querySelector<HTMLButtonElement>('#board-card-9-move')!.click();
    fixture.detectChanges();
    taskMenuItem('Archive')!.click();
    fixture.detectChanges();

    http.expectOne(`${TASKS_URL}/9/archive`).flush({});
    fixture.detectChanges();
    expect(groupedTitles('priority-3')).toEqual(['Review']);
  });
});
