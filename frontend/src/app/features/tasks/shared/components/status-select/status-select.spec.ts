import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { StatusesStore } from '../../../../settings/state/statuses.store';
import type { StatusCategory, StatusSetting } from '../../../../settings/types/settings.types';
import { StatusSelect } from './status-select';

function status(id: number, name: string, category: StatusCategory, color: string): StatusSetting {
  return {
    id,
    name,
    color,
    category,
    isDefault: false,
    taskCount: null,
    sortOrder: id,
    isArchived: false,
    archivedAt: null,
  };
}

const STATUSES = [
  status(1, 'Not started', 'todo', '#8f8e8a'),
  status(2, 'In progress', 'in_progress', '#2563eb'),
  status(3, 'Done', 'complete', '#2f7d4f'),
];

describe('StatusSelect', () => {
  function render(statusId: number | null) {
    const list = signal<readonly StatusSetting[]>(STATUSES);
    TestBed.configureTestingModule({
      providers: [
        {
          provide: StatusesStore,
          useValue: {
            loaded: () => true,
            byId: (id: number | null) => list().find((s) => s.id === id),
            byCategory: (category: StatusCategory) => list().filter((s) => s.category === category),
            ensureLoaded: () => of(list()),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(StatusSelect);
    fixture.componentRef.setInput('statusId', statusId);
    fixture.componentRef.setInput('taskTitle', 'Read a book');
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const picked: number[] = [];
    fixture.componentInstance.changed.subscribe((id) => picked.push(id));
    return { fixture, el, picked };
  }

  it('shows the status as a pill named for the task', () => {
    const { el } = render(2);
    const pill = el.querySelector<HTMLButtonElement>('.pill')!;

    expect(pill.textContent?.trim()).toBe('In progress');
    expect(pill.getAttribute('aria-label')).toBe(
      'Status of Read a book: In progress. Change status',
    );
    expect(pill.style.getPropertyValue('--status-color')).toBe('#2563eb');
  });

  it('opens a menu of statuses by category, with the current one checked', () => {
    const { fixture, el } = render(2);
    el.querySelector<HTMLButtonElement>('.pill')!.click();
    fixture.detectChanges();

    expect(el.querySelector('.pill')!.getAttribute('aria-expanded')).toBe('true');
    expect([...el.querySelectorAll('.group')].map((g) => g.textContent?.trim())).toEqual([
      'Todo',
      'In progress',
      'Complete',
    ]);
    const options = [...el.querySelectorAll<HTMLButtonElement>('.option')];
    expect(options.map((o) => o.textContent?.trim())).toEqual([
      'Not started',
      'In progress',
      'Done',
    ]);
    expect(options.map((o) => o.getAttribute('aria-checked'))).toEqual(['false', 'true', 'false']);
  });

  it('emits the picked status and closes', () => {
    const { fixture, el, picked } = render(1);
    el.querySelector<HTMLButtonElement>('.pill')!.click();
    fixture.detectChanges();
    el.querySelectorAll<HTMLButtonElement>('.option')[2].click();
    fixture.detectChanges();

    expect(picked).toEqual([3]);
    expect(el.querySelector('.menu')).toBeNull();
  });

  it('does not emit when the current status is picked again', () => {
    const { fixture, el, picked } = render(1);
    el.querySelector<HTMLButtonElement>('.pill')!.click();
    fixture.detectChanges();
    el.querySelectorAll<HTMLButtonElement>('.option')[0].click();

    expect(picked).toEqual([]);
  });

  it('says "No status" when the task has none', () => {
    const { el } = render(null);

    expect(el.querySelector('.pill')?.textContent?.trim()).toBe('No status');
  });
});
