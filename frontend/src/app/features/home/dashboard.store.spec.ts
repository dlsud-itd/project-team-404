import { TestBed } from '@angular/core/testing';
import { DASHBOARD_PROJECTS, DASHBOARD_TASKS, task } from './testing/dashboard-fixture';
import { DashboardStore, toDateKey } from './dashboard.store';

const NOW = new Date(2026, 9, 30, 9, 0, 0);

describe('DashboardStore', () => {
  let store: DashboardStore;

  const titles = (tasks: { title: string }[]) => tasks.map((item) => item.title);

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    TestBed.configureTestingModule({ providers: [DashboardStore] });
    store = TestBed.inject(DashboardStore);
  });

  afterEach(() => vi.useRealTimers());

  it('starts empty instead of displaying sample content', () => {
    expect(store.projects()).toEqual([]);
    expect(store.tasks()).toEqual([]);
    expect(store.loaded()).toBe(false);
  });

  it('formats dates as local YYYY-MM-DD keys', () => {
    expect(toDateKey(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(store.today()).toBe('2026-10-30');
  });

  it('updates task statuses when the current date changes while the dashboard is open', () => {
    store.setData(DASHBOARD_PROJECTS, DASHBOARD_TASKS);
    vi.setSystemTime(new Date(2026, 9, 31, 0, 1, 0));
    vi.advanceTimersByTime(60_000);

    expect(store.today()).toBe('2026-10-31');
    expect(titles(store.byStatus().overdue)).toContain('Read chapter 4');
  });

  it('derives counts and statuses from loaded API models', () => {
    store.setData(DASHBOARD_PROJECTS, DASHBOARD_TASKS);

    expect(store.openTasks()).toHaveLength(8);
    expect(store.doneToday()).toBe(1);
    expect(store.overdueCount()).toBe(2);
    const { current, upcoming, overdue, done } = store.byStatus();
    expect(titles(overdue)).toEqual(['Submit lab report', 'Reply to client email']);
    expect(titles(current)).toEqual(['Read chapter 4', 'Team stand-up notes']);
    expect(titles(upcoming)).toEqual([
      'Study for quiz',
      'Prepare sprint demo',
      'Call grandma',
      'Plan weekend trip',
    ]);
    expect(titles(done)).toEqual(['Gym session']);
    expect(store.loaded()).toBe(true);
  });

  it('counts open tasks by project and priority', () => {
    store.setData(DASHBOARD_PROJECTS, DASHBOARD_TASKS);

    expect([...store.projectCounts()]).toEqual([
      [1, 3],
      [2, 3],
      [3, 2],
    ]);
    expect(Object.fromEntries(store.priorityCounts())).toEqual({ 1: 3, 2: 3, 3: 2 });
  });

  it('filters live tasks by project or priority and sorts open tasks first', () => {
    store.setData(DASHBOARD_PROJECTS, DASHBOARD_TASKS);
    store.filter.set({ projectId: 3 });
    expect(titles(store.filteredTasks())).toEqual([
      'Call grandma',
      'Plan weekend trip',
      'Gym session',
    ]);

    store.filter.set({ priorityId: 1 });
    expect(titles(store.filteredTasks())).toEqual([
      'Submit lab report',
      'Study for quiz',
      'Prepare sprint demo',
    ]);
  });

  it('uses configured priority order before due date on the dashboard', () => {
    store.setData(DASHBOARD_PROJECTS, [
      { ...task(10, 'High priority due later', 1, 42, '2026-11-06'), prioritySortOrder: 0 },
      { ...task(11, 'Medium priority', 1, 23, '2026-11-03'), prioritySortOrder: 1 },
      { ...task(12, 'Low priority due sooner', 1, 7, '2026-10-31'), prioritySortOrder: 2 },
    ]);

    store.filter.set({ projectId: 1 });
    expect(titles(store.byStatus().upcoming)).toEqual([
      'High priority due later',
      'Medium priority',
      'Low priority due sooner',
    ]);
  });

  it('updates completion and removes tasks after successful API actions', () => {
    store.setData(DASHBOARD_PROJECTS, DASHBOARD_TASKS);
    const completedAt = new Date(2026, 9, 30, 11).toISOString();
    store.setTaskCompletion(6, completedAt);
    expect(store.tasks().find((item) => item.id === 6)).toMatchObject({
      done: true,
      doneOn: '2026-10-30',
    });
    expect(store.doneToday()).toBe(2);

    store.setTaskCompletion(6, null);
    expect(store.tasks().find((item) => item.id === 6)?.done).toBe(false);
    store.removeTask(6);
    expect(titles(store.tasks())).not.toContain('Study for quiz');
  });

  it('adds or replaces a task returned by the API', () => {
    store.setData(DASHBOARD_PROJECTS, DASHBOARD_TASKS);
    store.upsertTask(task(10, 'Write essay', 1, 1, '2026-10-30'));
    expect(store.tasks().at(-1)).toMatchObject({ title: 'Write essay', done: false });

    store.upsertTask(task(10, 'Revised essay', 1, 1, '2026-10-30'));
    expect(store.tasks().filter((item) => item.id === 10)).toHaveLength(1);
    expect(store.tasks().find((item) => item.id === 10)?.title).toBe('Revised essay');
  });

  it('does not synthesize future task instances in the calendar', () => {
    store.setData(DASHBOARD_PROJECTS, []);
    store.upsertTask({
      ...task(30, 'Weekly review', 1, 2, null),
      scheduledDate: '2026-11-02',
      isRecurring: true,
      recurrence: 'weekly',
      recurrenceDays: [1, 3],
    });

    expect(store.tasksByDay().get('2026-11-02')?.[0].title).toBe('Weekly review');
    expect(store.tasksByDay().has('2026-11-04')).toBe(false);
  });

  it('keeps persisted future instances visible after completing an occurrence', () => {
    store.setData(DASHBOARD_PROJECTS, [
      {
        ...task(31, 'Weekly review', 1, 2, '2026-11-02'),
        isRecurring: true,
        recurrence: 'weekly',
        recurrenceDays: [1, 3],
      },
      {
        ...task(32, 'Weekly review', 1, 2, '2026-11-04'),
        isRecurring: true,
        recurrence: 'weekly',
        recurrenceDays: [1, 3],
      },
    ]);
    store.setTaskCompletion(31, new Date(2026, 10, 2, 10).toISOString());

    expect(store.tasksByDay().get('2026-11-02')?.[0].done).toBe(true);
    expect(store.tasksByDay().get('2026-11-04')?.[0]).toMatchObject({
      title: 'Weekly review',
      done: false,
      id: 32,
    });
  });

  it('keeps Inbox, excludes archived projects and calendar ignores tasks without a due date', () => {
    store.setData(
      [
        ...DASHBOARD_PROJECTS,
        { ...DASHBOARD_PROJECTS[0], projectId: 5, name: 'Archived', isArchived: true },
      ],
      [task(10, 'Unscheduled', 4, 2, null)],
    );

    expect(store.projects().map((project) => project.name)).toEqual([
      'Inbox',
      'School',
      'Work',
      'Personal',
    ]);
    expect(store.tasksByDay().size).toBe(0);
    expect(store.byStatus().unscheduled.map((item) => item.title)).toEqual(['Unscheduled']);
  });

  it('puts a one-off task with only a start date on that day, without making it overdue', () => {
    store.setData(DASHBOARD_PROJECTS, [
      { ...task(11, 'Task sa Dec 6', 4, 2, null), scheduledDate: '2026-10-01' },
    ]);

    const [placed] = store.tasksByDay().get('2026-10-01') ?? [];
    expect(placed?.title).toBe('Task sa Dec 6');
    expect(placed?.due).toBeNull();
  });

  it('shows actual weekly and monthly task records on their calendar dates', () => {
    const monthly = {
      ...task(20, 'Monthly report', 1, 2, null),
      scheduledDate: '2026-10-02',
      isRecurring: true,
      recurrence: 'monthly' as const,
      recurrenceDays: [2, 24],
    };
    const monthlyInstance = {
      ...monthly,
      id: 22,
      due: '2026-11-24',
      scheduledDate: '2026-11-24',
    };
    const weekly = {
      ...task(21, 'Weekly review', 1, 2, null),
      scheduledDate: '2026-11-02',
      isRecurring: true,
      recurrence: 'weekly' as const,
      recurrenceDays: [1, 3],
    };
    const weeklyInstance = {
      ...weekly,
      id: 23,
      due: '2026-11-04',
      scheduledDate: '2026-11-04',
    };
    store.setData(DASHBOARD_PROJECTS, [monthly, monthlyInstance, weekly, weeklyInstance]);

    expect(
      store
        .tasksByDay()
        .get('2026-11-04')
        ?.map((item) => item.title),
    ).toContain('Weekly review');
    expect(
      store
        .tasksByDay()
        .get('2026-11-24')
        ?.map((item) => item.title),
    ).toContain('Monthly report');
    expect(store.tasksByDay().has('2026-12-02')).toBe(false);
  });
});
