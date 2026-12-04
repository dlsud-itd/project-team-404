import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { SessionService } from '../../../../../auth/session/session.service';
import {
  TASK_MENU_LABELS,
  taskMenuItem,
  taskMenuLabels,
} from '../../../../shared/testing/task-actions-menu';
import { timelineBar } from '../../testing/timeline-fixtures';
import type { ApiTimelineBar } from '../../types/task-timeline.types';
import { StatusesStore } from '../../../../../settings/state/statuses.store';
import type { StatusSetting } from '../../../../../settings/types/settings.types';
import { CARD_DELAY_MS, TimelineBar } from './timeline-bar';

const WEEK = { from: '2026-11-23', to: '2026-11-29' };

describe('TimelineBar', () => {
  let fixture: ComponentFixture<TimelineBar>;
  let host: HTMLElement;
  let events: string[];

  const bar = () => host.querySelector<HTMLElement>('.bar')!;
  const check = () => host.querySelector<HTMLButtonElement>('.check')!;
  const title = () => host.querySelector<HTMLButtonElement>('.title')!;

  function render(value: ApiTimelineBar, busy = false): void {
    fixture.componentRef.setInput('bar', value);
    fixture.componentRef.setInput('window', WEEK);
    fixture.componentRef.setInput('busy', busy);
    fixture.detectChanges();
  }

  function rightClick(): void {
    bar().dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 20 }),
    );
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: SessionService, useValue: { currentUser: () => ({ timezone: 'UTC' }) } },
      ],
    });
    fixture = TestBed.createComponent(TimelineBar);
    host = fixture.nativeElement;
    events = [];
    fixture.componentInstance.open.subscribe(() => events.push('open'));
    fixture.componentInstance.toggleDone.subscribe(() => events.push('toggle'));
    fixture.componentInstance.archive.subscribe(() => events.push('archive'));
  });

  afterEach(() => fixture.destroy());

  it('sits from the start of its first day to the end of its last', () => {
    render(timelineBar(1, 'Draft recap', '2026-11-24', '2026-11-26'));
    expect(parseFloat(host.style.left)).toBeCloseTo((1 / 7) * 100);
    expect(parseFloat(host.style.width)).toBeCloseTo((3 / 7) * 100);
    expect(host.style.display).toBe('');
  });

  it('shows a round checkbox before the title', () => {
    render(timelineBar(41, 'Draft recap', '2026-11-24', '2026-11-26'));
    expect(check().getAttribute('role')).toBe('checkbox');
    expect(check().getAttribute('aria-checked')).toBe('false');
    expect(check().getAttribute('aria-label')).toBe('Mark Draft recap done');
    expect(check().style.getPropertyValue('--priority-accent')).toBe('#D59B38');
    expect(
      check().compareDocumentPosition(title()) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    render(timelineBar(41, 'Draft recap', '2026-11-24', '2026-11-26', { isDone: true }));
    expect(check().getAttribute('aria-checked')).toBe('true');
    expect(check().getAttribute('aria-label')).toBe('Mark Draft recap not done');
  });

  it('ticks the task without opening it, and waits while a change saves', () => {
    render(timelineBar(1, 'Draft', '2026-11-24'));
    check().click();
    expect(events).toEqual(['toggle']);

    render(timelineBar(1, 'Draft', '2026-11-24'), true);
    expect(check().disabled).toBe(true);
    check().click();
    expect(events).toEqual(['toggle']);
  });

  it('opens the task when its title or the bar is clicked', () => {
    render(timelineBar(1, 'Draft', '2026-11-24'));
    title().click();
    bar().click();
    expect(events).toEqual(['open', 'open']);
  });

  it('labels the title with the dates, and uses the project colour', () => {
    render(timelineBar(41, 'Draft recap', '2026-11-24', '2026-11-26'));
    expect(title().textContent?.trim()).toBe('Draft recap');
    expect(title().getAttribute('aria-label')).toBe('Draft recap, Nov 24 – Nov 26, 2026');
    // The details card replaces the browser's plain tooltip.
    expect(title().hasAttribute('title')).toBe(false);
    expect(bar().style.getPropertyValue('--project-color')).toBe('#2f7d6d');
  });

  describe('details card', () => {
    const card = () => document.querySelector<HTMLElement>('.card');
    const cardText = (selector: string) =>
      card()?.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim();
    const chips = () =>
      [...(card()?.querySelectorAll('.chip') ?? [])].map((chip) =>
        chip.textContent?.replace(/\s+/g, ' ').trim(),
      );

    function hover(): void {
      bar().dispatchEvent(new MouseEvent('mouseenter'));
      vi.advanceTimersByTime(CARD_DELAY_MS);
      fixture.detectChanges();
    }

    beforeEach(() => {
      vi.useFakeTimers();
      TestBed.inject(StatusesStore);
      vi.spyOn(TestBed.inject(StatusesStore), 'byId').mockImplementation((id) =>
        id === 7 ? ({ id: 7, name: 'In progress', color: '#3b82f6' } as StatusSetting) : undefined,
      );
      vi.spyOn(TestBed.inject(StatusesStore), 'loaded').mockReturnValue(true);
    });

    afterEach(() => vi.useRealTimers());

    it('shows the task’s details after the pointer rests on the bar', () => {
      render(
        timelineBar(41, 'Draft recap', '2026-11-24', '2026-11-26', {
          statusId: 7,
          recurrence: 'weekly',
        }),
      );
      bar().dispatchEvent(new MouseEvent('mouseenter'));
      vi.advanceTimersByTime(CARD_DELAY_MS - 1);
      fixture.detectChanges();
      expect(card()).toBeNull();

      vi.advanceTimersByTime(1);
      fixture.detectChanges();
      expect(cardText('.card-project')).toBe('Launch');
      expect(cardText('.card-title')).toBe('Draft recap');
      expect(cardText('.card-dates span')).toBe('Nov 24 – Nov 26, 2026');
      expect(cardText('.card-length')).toBe('3 days');
      expect(chips()).toEqual(['In progress', 'Medium priority', 'Repeats weekly']);
      expect(card()?.getAttribute('aria-hidden')).toBe('true');
    });

    it('marks an overdue or completed task, and an Inbox one', () => {
      render(
        timelineBar(1, 'Late', '2026-11-24', '2026-11-24', {
          isOverdue: true,
          projectId: null,
          projectName: null,
        }),
      );
      hover();
      expect(cardText('.card-project')).toBe('Inbox');
      expect(cardText('.card-dates span')).toBe('Nov 24, 2026');
      expect(cardText('.card-length')).toBe('1 day');
      expect(card()?.querySelector('.chip.overdue')?.textContent?.trim()).toBe('Overdue');

      render(timelineBar(2, 'Finished', '2026-11-24', '2026-11-24', { isDone: true }));
      expect(card()?.classList).toContain('done');
      expect(card()?.querySelector('.chip.completed')?.textContent?.trim()).toBe('Completed');
    });

    it('goes away when the pointer leaves, on a press, and when the menu opens', () => {
      render(timelineBar(1, 'Draft', '2026-11-24'));
      hover();
      bar().dispatchEvent(new MouseEvent('mouseleave'));
      fixture.detectChanges();
      expect(card()).toBeNull();

      hover();
      bar().dispatchEvent(new MouseEvent('mousedown'));
      fixture.detectChanges();
      expect(card()).toBeNull();

      hover();
      rightClick();
      expect(card()).toBeNull();
    });

    it('does not show when the pointer only passes over', () => {
      render(timelineBar(1, 'Draft', '2026-11-24'));
      bar().dispatchEvent(new MouseEvent('mouseenter'));
      vi.advanceTimersByTime(100);
      bar().dispatchEvent(new MouseEvent('mouseleave'));
      vi.advanceTimersByTime(CARD_DELAY_MS);
      fixture.detectChanges();
      expect(card()).toBeNull();
    });
  });

  it('opens the task actions menu on right-click; Archive goes through the timeline', () => {
    render(timelineBar(1, 'Draft', '2026-11-24'));
    rightClick();
    expect(taskMenuLabels()).toEqual(TASK_MENU_LABELS);

    taskMenuItem('Archive')!.click();
    fixture.detectChanges();
    expect(events).toEqual(['archive']);
  });

  it('has a "..." button that opens the same menu without opening the task', () => {
    render(timelineBar(1, 'Draft', '2026-11-24'));
    bar().querySelector<HTMLButtonElement>('.task-more')!.click();
    fixture.detectChanges();

    expect(taskMenuLabels()).toEqual(TASK_MENU_LABELS);
    expect(events).toEqual([]);
  });

  it('shows and says when a task is overdue or completed', () => {
    render(timelineBar(1, 'Late', '2026-11-24', '2026-11-24', { isOverdue: true }));
    expect(bar().classList).toContain('overdue');
    expect(title().getAttribute('aria-label')).toBe('Late, Nov 24, 2026, Overdue');

    render(timelineBar(2, 'Finished', '2026-11-24', '2026-11-24', { isDone: true }));
    expect(bar().classList).toContain('done');
    expect(bar().classList).not.toContain('overdue');
    expect(title().getAttribute('aria-label')).toContain('Finished, Nov 24, 2026, Completed');
  });

  it('marks ends cut off by the window, and keeps the full dates in its label', () => {
    render(timelineBar(1, 'Long', '2026-11-20', '2026-12-02'));
    expect(bar().classList).toContain('cut-start');
    expect(bar().classList).toContain('cut-end');
    expect(host.querySelectorAll('.cut')).toHaveLength(2);
    expect(parseFloat(host.style.left)).toBe(0);
    expect(parseFloat(host.style.width)).toBeCloseTo(100);
    expect(title().getAttribute('aria-label')).toBe('Long, Nov 20 – Dec 2, 2026');
  });

  it('is hidden when wholly outside the window', () => {
    render(timelineBar(1, 'Later', '2026-12-10'));
    expect(host.style.display).toBe('none');
  });
});
