import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DashboardStore, type Task } from '../dashboard.store';
import { DayTasksDialog } from './day-tasks-dialog';

const DAY = '2026-12-10';

function task(id: number, title: string, done = false): Task {
  return { id, title, projectId: null, priorityId: 1, due: DAY, done };
}

describe('DayTasksDialog', () => {
  const setTaskCompletion = vi.fn();

  function render(tasks: Task[]) {
    setTaskCompletion.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: DashboardStore,
          useValue: { tasksByDay: signal(new Map([[DAY, tasks]])), setTaskCompletion },
        },
      ],
    });
    const fixture = TestBed.createComponent(DayTasksDialog);
    fixture.componentRef.setInput('date', DAY);
    fixture.detectChanges();
    return fixture;
  }

  it("lists the day's tasks, open ones first, with how many are left", () => {
    const fixture = render([task(1, 'Pay rent', true), task(2, 'Read a book')]);
    const page = fixture.nativeElement as HTMLElement;

    expect(page.querySelector('h2')?.textContent).toBe('Thursday, December 10');
    expect(page.querySelector('.count')?.textContent).toBe('1 task to do, 1 done');
    expect([...page.querySelectorAll('.task .title')].map((t) => t.textContent)).toEqual([
      'Read a book',
      'Pay rent',
    ]);
    expect(page.querySelectorAll('.task.done')).toHaveLength(1);
  });

  it('offers Add task and View all for the day', () => {
    const fixture = render([task(1, 'Read a book')]);
    const page = fixture.nativeElement as HTMLElement;
    const added: string[] = [];
    const viewed: string[] = [];
    fixture.componentInstance.addTask.subscribe((date) => added.push(date));
    fixture.componentInstance.viewAll.subscribe((date) => viewed.push(date));

    page.querySelector<HTMLButtonElement>('.primary')!.click();
    page.querySelector<HTMLButtonElement>('.secondary')!.click();

    expect(page.querySelector('.primary')?.textContent?.trim()).toBe('Add task');
    expect(page.querySelector('.secondary')?.textContent?.trim()).toBe('View all');
    expect(added).toEqual([DAY]);
    expect(viewed).toEqual([DAY]);
  });

  it('ticks a task off from the dialog, and back if saving fails', () => {
    const fixture = render([task(2, 'Read a book')]);
    const page = fixture.nativeElement as HTMLElement;
    const http = TestBed.inject(HttpTestingController);
    const circle = page.querySelector<HTMLButtonElement>('button.circle')!;
    expect(circle.getAttribute('aria-label')).toBe('Mark done: Read a book');

    circle.click();
    expect(setTaskCompletion).toHaveBeenCalledWith(2, expect.any(String));
    const request = http.expectOne((r) => r.method === 'PUT' && r.url.endsWith('/api/tasks/2'));

    request.flush(null, { status: 500, statusText: 'Server Error' });
    expect(setTaskCompletion).toHaveBeenLastCalledWith(2, null);
    http.verify();
  });
});
