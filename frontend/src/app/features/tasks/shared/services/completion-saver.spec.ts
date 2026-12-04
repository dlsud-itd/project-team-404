import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { TaskService } from '../../task-crud/services/task.service';
import { CompletionSaver, completionSave } from './completion-saver';

describe('CompletionSaver', () => {
  let saver: CompletionSaver;
  let update: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    // test-setup.ts saves at once; these tests check the wait itself.
    completionSave.delayMs = 1000;
    update = vi.fn(() => of({ id: 7, isDone: true }));
    TestBed.configureTestingModule({
      providers: [{ provide: TaskService, useValue: { update } }],
    });
    saver = TestBed.inject(CompletionSaver);
  });

  afterEach(() => {
    completionSave.delayMs = 0;
    vi.useRealTimers();
  });

  it('waits a moment after the tick before saving', () => {
    const saved = vi.fn();
    saver.set(7, true, false, { saved });

    vi.advanceTimersByTime(999);
    expect(update).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(update).toHaveBeenCalledOnce();
    expect(update.mock.calls[0][0]).toBe(7);
    expect(update.mock.calls[0][1].completedAt).toEqual(expect.any(String));
    expect(saved).toHaveBeenCalledOnce();
  });

  it('saves nothing when the task is ticked and unticked again', () => {
    const cancelled = vi.fn();
    saver.set(7, true, false);
    vi.advanceTimersByTime(500);
    saver.set(7, false, true, { cancelled });

    vi.advanceTimersByTime(5000);
    expect(update).not.toHaveBeenCalled();
    expect(cancelled).toHaveBeenCalledOnce();
  });

  it('sends one save for check, uncheck, check, timed from the last click', () => {
    saver.set(7, true, false);
    vi.advanceTimersByTime(800);
    saver.set(7, false, true);
    vi.advanceTimersByTime(800);
    saver.set(7, true, false);

    vi.advanceTimersByTime(999);
    expect(update).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(update).toHaveBeenCalledOnce();
  });

  it('unticks a done task by sending a null completedAt', () => {
    saver.set(7, false, true);
    vi.advanceTimersByTime(1000);

    expect(update).toHaveBeenCalledWith(7, { completedAt: null });
  });

  it('keeps each task to its own wait', () => {
    saver.set(7, true, false);
    vi.advanceTimersByTime(600);
    saver.set(8, true, false);
    vi.advanceTimersByTime(400);

    expect(update.mock.calls.map(([id]) => id)).toEqual([7]);
    vi.advanceTimersByTime(600);
    expect(update.mock.calls.map(([id]) => id)).toEqual([7, 8]);
  });

  it('reports sending, then failed and finished when the save fails', () => {
    update.mockReturnValue(throwError(() => new Error('offline')));
    const calls: string[] = [];
    saver.set(7, true, false, {
      sending: () => calls.push('sending'),
      saved: () => calls.push('saved'),
      failed: () => calls.push('failed'),
      finished: () => calls.push('finished'),
    });
    vi.advanceTimersByTime(1000);

    expect(calls).toEqual(['sending', 'failed', 'finished']);
  });
});
