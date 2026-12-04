import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TaskActionsService } from '../../../task-actions/task-actions.service';
import { HOLD_MS } from '../../../shared/directives/task-press.directive';
import { SessionService } from '../../../../auth/session/session.service';
import type { Task } from '../../../shared/types/task.types';
import { formatDate } from '../../../task-scheduling/utils/date-format.util';
import { TaskItem } from './task-item';

const STUDY: Task = {
  taskId: 1,
  projectId: 10,
  createdAt: '2026-10-02T18:00:00.000Z',
  updatedAt: '2026-10-02T19:45:00.000Z',
  priorityId: 1,
  title: 'Study ILT Module 4',
  description: 'Read all lessons',
  scheduledDate: null,
  dueDate: '2099-10-02',
  recurrence: 'none',
  recurrenceDays: [],
  recurrenceEndDate: null,
  completedAt: null,
  sortOrder: 0,
  isRecurring: false,
  isArchived: false,
  labels: [{ labelId: 3, name: 'Study', color: '#2563EB' }],
};
const BARE: Task = {
  ...STUDY,
  priorityId: 3,
  description: null,
  dueDate: null,
  labels: [],
};

describe('TaskItem', () => {
  let fixture: ComponentFixture<TaskItem>;
  let page: HTMLElement;

  const el = <T extends HTMLElement>(selector: string) => page.querySelector(selector) as T | null;
  const text = (selector: string) => el(selector)?.textContent?.trim() ?? '';

  function render(task: Task): void {
    fixture.componentRef.setInput('task', task);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TaskItem],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: SessionService, useValue: { currentUser: () => ({ timezone: 'Asia/Manila' }) } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(TaskItem);
    page = fixture.nativeElement;
  });

  it('shows the title, description, priority and labels', () => {
    render(STUDY);

    expect(text('.title')).toBe('Study ILT Module 4');
    expect(text('.description')).toBe('Read all lessons');
    expect(el('.item')?.hasAttribute('title')).toBe(false);
    expect(text('.visually-hidden')).toBe('High priority');
    expect(text('.label')).toBe('Study');
  });

  it('shows the end date', () => {
    render(STUDY);

    expect(text('.due')).toBe(`Ends ${formatDate('2099-10-02')}`);
  });

  it('highlights an overdue task in its priority color and says so to screen readers', () => {
    render({ ...STUDY, dueDate: '2020-01-02' });

    const item = el<HTMLElement>('.item')!;
    expect(item.classList).toContain('overdue-row');
    expect(item.style.getPropertyValue('--row-accent')).not.toBe('');
    expect(page.textContent).toContain('Overdue');
  });

  it('does not highlight a task that is not overdue', () => {
    render(STUDY);

    expect(el('.item')?.classList).not.toContain('overdue-row');
    expect(page.textContent).not.toContain('Overdue');
  });

  it('keeps creation and update timestamps out of the task list', () => {
    render(STUDY);

    expect(el('app-created-updated-timestamps')).toBeNull();
  });

  it('shows a start date even when the task has no end date', () => {
    render({ ...BARE, scheduledDate: '2099-10-03' });

    expect(text('.scheduled')).toBe(`Starts ${formatDate('2099-10-03')}`);
  });

  it('leaves out the parts a task does not have', () => {
    render(BARE);

    expect(el('.description')).toBeNull();
    // The meta line always names the priority, and holds nothing else here.
    expect(el('.meta')?.children).toHaveLength(1);
    expect(el('.meta .priority-name')).not.toBeNull();
    expect(el('.labels')).toBeNull();
  });

  it('marks completed and repeating tasks', () => {
    render({
      ...BARE,
      completedAt: '2026-10-01T10:00:00Z',
      recurrence: 'weekly',
      recurrenceDays: [],
      recurrenceEndDate: null,
      isRecurring: true,
    });

    expect(el('.item')?.classList).toContain('done');
    expect(text('.complete')).toBe('Done');
    expect(page.textContent).toContain('Every week');
  });

  it('shows the title as plain text, not a link', () => {
    render(STUDY);

    expect(text('.title')).toBe('Study ILT Module 4');
    expect(el('.title a, .title button')).toBeNull();
  });

  it('opens the task actions menu from its "..." button; tasks are deleted only from the Archive', () => {
    render(STUDY);
    const actions = TestBed.inject(TaskActionsService);
    const open = vi.spyOn(actions, 'openMenu');

    const more = el<HTMLButtonElement>('button.task-more')!;
    expect(more.getAttribute('aria-label')).toBe('Actions for Study ILT Module 4');
    more.click();

    expect(open).toHaveBeenCalledWith(
      expect.objectContaining({ taskId: 1, projectId: 10, title: 'Study ILT Module 4' }),
      more,
    );
    expect(page.textContent).not.toContain('Delete');
  });

  it('opens the task actions menu on right-click', () => {
    render(STUDY);
    const open = vi.spyOn(TestBed.inject(TaskActionsService), 'openMenu');

    el('.item')!.dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 50 }),
    );

    expect(open).toHaveBeenCalledWith(expect.objectContaining({ taskId: 1 }), { x: 40, y: 50 });
  });

  it('ticks the task through the API; the server picks the default Complete status', () => {
    render(STUDY);
    const http = TestBed.inject(HttpTestingController);

    el<HTMLInputElement>('input.task-checkbox')!.click();

    const request = http.expectOne((req) => req.url.endsWith('/api/tasks/1'));
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toMatchObject({ isDone: true });
    expect(request.request.body.statusId).toBeUndefined();
    http.verify();
  });

  it('starts the task (default In progress status) when held', () => {
    vi.useFakeTimers();
    try {
      render(STUDY);
      const start = vi.spyOn(TestBed.inject(TaskActionsService), 'setDefaultStatus');
      const item = el('.item')!;

      item.dispatchEvent(
        new PointerEvent('pointerdown', {
          bubbles: true,
          isPrimary: true,
          button: 0,
          pointerType: 'mouse',
        }),
      );
      vi.advanceTimersByTime(HOLD_MS);

      expect(start).toHaveBeenCalledWith(expect.objectContaining({ taskId: 1 }), 'in_progress');
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not start the task when the pointer moves before the hold ends', () => {
    vi.useFakeTimers();
    try {
      render(STUDY);
      const start = vi.spyOn(TestBed.inject(TaskActionsService), 'setDefaultStatus');
      const item = el('.item')!;

      item.dispatchEvent(
        new PointerEvent('pointerdown', { bubbles: true, isPrimary: true, clientX: 0, clientY: 0 }),
      );
      item.dispatchEvent(
        new PointerEvent('pointermove', { bubbles: true, clientX: 30, clientY: 0 }),
      );
      vi.advanceTimersByTime(HOLD_MS);

      expect(start).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows priority as a small marker with a tooltip, not as a task tint or tag', () => {
    render(STUDY);

    const item = el<HTMLElement>('.item')!;
    expect(item.classList).not.toContain('priority-tint');
    expect(item.hasAttribute('title')).toBe(false);
    expect(item.style.getPropertyValue('--priority-accent')).not.toBe('');
    expect(item.style.getPropertyValue('--priority-bg')).toBe('');
    expect(el('.priority')).toBeNull();
  });
});
