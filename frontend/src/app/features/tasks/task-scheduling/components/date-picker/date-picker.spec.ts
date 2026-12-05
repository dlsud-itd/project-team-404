import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { DatePicker } from './date-picker';

describe('DatePicker', () => {
  let fixture: ComponentFixture<DatePicker>;
  let page: HTMLElement;
  let control: FormControl<string>;

  const input = () => page.querySelector('#task-due-date') as HTMLInputElement;
  const clear = () => page.querySelector('.clear') as HTMLButtonElement | null;
  const toggleCalendar = () => page.querySelector('.calendar-toggle') as HTMLButtonElement;
  const dateInCurrentMonth = (day: number) => {
    const now = new Date();
    const pad = (value: number) => String(value).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(day)}`;
  };

  function render(
    value = '',
    error: string | null = null,
    min: string | null = null,
    max: string | null = null,
  ): void {
    control = new FormControl(value, { nonNullable: true });
    fixture.componentRef.setInput('control', control);
    fixture.componentRef.setInput('fieldId', 'task-due-date');
    fixture.componentRef.setInput('label', 'End date');
    fixture.componentRef.setInput('error', error);
    fixture.componentRef.setInput('min', min);
    fixture.componentRef.setInput('max', max);
    fixture.detectChanges();
  }

  beforeEach(() => {
    fixture = TestBed.createComponent(DatePicker);
    page = fixture.nativeElement;
  });

  it('labels the date field and shows a formatted selected date', () => {
    render('2026-10-02');

    const label = page.querySelector('label[for="task-due-date"]');
    expect(label?.textContent).toContain('End date');
    expect(label?.textContent).toContain('(optional)');
    expect(input().type).toBe('text');
    expect(input().readOnly).toBe(true);
    expect(input().getAttribute('data-date-value')).toBe('2026-10-02');
    expect(input().value).not.toBe('');

    toggleCalendar().click();
    fixture.detectChanges();
    expect(page.querySelector('[role="dialog"]')).toBeTruthy();
  });

  it('keeps dates outside the configured range unavailable', () => {
    render('2026-10-05', null, '2026-10-05', '2026-10-06');
    toggleCalendar().click();
    fixture.detectChanges();

    expect(page.querySelector<HTMLButtonElement>('[data-date="2026-10-04"]')?.disabled).toBe(true);
    expect(page.querySelector<HTMLButtonElement>('[data-date="2026-10-05"]')?.disabled).toBe(false);
    expect(page.querySelector<HTMLButtonElement>('[data-date="2026-10-07"]')?.disabled).toBe(true);
    expect(page.querySelector<HTMLButtonElement>('[aria-label="Previous month"]')?.disabled).toBe(
      true,
    );
    expect(page.querySelector<HTMLButtonElement>('[aria-label="Next month"]')?.disabled).toBe(true);
  });

  it('updates the control and reports the edit when the user picks a date', () => {
    render('2026-10-01');
    let edits = 0;
    fixture.componentInstance.edited.subscribe(() => edits++);

    toggleCalendar().click();
    fixture.detectChanges();
    page.querySelector<HTMLButtonElement>('[data-date="2026-10-09"]')!.click();
    fixture.detectChanges();

    expect(control.value).toBe('2026-10-09');
    expect(input().getAttribute('data-date-value')).toBe('2026-10-09');
    expect(edits).toBe(1);
  });

  it('announces an error and marks the input invalid', () => {
    render('', 'Repeating tasks need an end date.');

    const status = page.querySelector('#task-due-date-status');
    expect(status?.textContent?.trim()).toBe('Repeating tasks need an end date.');
    expect(status?.getAttribute('aria-live')).toBe('polite');
    expect(input().getAttribute('aria-describedby')).toBe('task-due-date-status');
    expect(input().getAttribute('aria-invalid')).toBe('true');
  });

  it('offers Clear only when there is a date', () => {
    render();
    expect(clear()).toBeNull();

    toggleCalendar().click();
    fixture.detectChanges();
    page.querySelector<HTMLButtonElement>(`[data-date="${dateInCurrentMonth(9)}"]`)!.click();
    fixture.detectChanges();

    expect(clear()?.type).toBe('button');
    expect(clear()?.getAttribute('aria-label')).toBe('Clear end date');
  });

  it('clears the date with Clear and reports the edit', () => {
    render('2026-10-02');
    let edits = 0;
    fixture.componentInstance.edited.subscribe(() => edits++);

    clear()?.click();
    fixture.detectChanges();

    expect(control.value).toBe('');
    expect(control.dirty).toBe(true);
    expect(edits).toBe(1);
    expect(clear()).toBeNull();
  });

  it('omits (optional) and hides Clear when required is true', () => {
    render('2026-10-02');
    fixture.componentRef.setInput('required', true);
    fixture.detectChanges();

    const label = page.querySelector('label[for="task-due-date"]');
    expect(label?.textContent).not.toContain('(optional)');
    expect(clear()).toBeNull();
  });

  it('can hide the optional caption without making the date required', () => {
    render('2026-10-02');
    fixture.componentRef.setInput('showOptionalLabel', false);
    fixture.detectChanges();

    const label = page.querySelector('label[for="task-due-date"]');
    expect(label?.textContent).not.toContain('(optional)');
    expect(clear()).not.toBeNull();
  });
});
