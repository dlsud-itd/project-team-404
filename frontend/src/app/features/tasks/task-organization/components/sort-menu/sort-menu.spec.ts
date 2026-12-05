import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  cancelOptionsDialog,
  checkedChoices,
  chooseOption,
  optionsDialog,
  optionsDialogTitle,
  saveOptionsDialog,
} from '../../../../../shared/testing/options-dialog';
import { SortMenu, type SortChange, type SortOption } from './sort-menu';

const OPTIONS: SortOption[] = [
  { value: '', label: 'Default order' },
  { value: 'dueDate', label: 'Due date' },
  { value: 'title', label: 'Title' },
];

describe('SortMenu', () => {
  let fixture: ComponentFixture<SortMenu>;
  let host: HTMLElement;
  let changes: SortChange[];

  const trigger = () => host.querySelector<HTMLButtonElement>('.icon-trigger')!;

  function render(value: string, direction: 'asc' | 'desc' = 'asc'): void {
    fixture.componentRef.setInput('value', value);
    fixture.componentRef.setInput('direction', direction);
    fixture.detectChanges();
  }

  function open(): void {
    trigger().click();
    fixture.detectChanges();
  }

  beforeEach(() => {
    fixture = TestBed.createComponent(SortMenu);
    host = fixture.nativeElement;
    fixture.componentRef.setInput('options', OPTIONS);
    fixture.componentRef.setInput('label', 'Sort tasks');
    changes = [];
    fixture.componentInstance.changed.subscribe((change) => changes.push(change));
    render('');
  });

  afterEach(() => {
    if (optionsDialog()) cancelOptionsDialog();
    fixture.destroy();
  });

  it('is a sort icon that names the sort in effect', () => {
    expect(trigger().getAttribute('aria-label')).toBe('Sort tasks');
    expect(trigger().getAttribute('aria-haspopup')).toBe('dialog');
    expect(trigger().classList).not.toContain('active');

    render('dueDate', 'desc');
    expect(trigger().getAttribute('aria-label')).toBe('Sort tasks: Due date');
    expect(trigger().classList).toContain('active');
  });

  it('opens a dialog with the fields, the current one picked', () => {
    render('dueDate', 'desc');
    open();

    expect(optionsDialogTitle()).toBe('Sort tasks');
    expect(checkedChoices()).toEqual(['Due date', 'Descending']);
  });

  it('only offers a direction for a field other than the natural order', () => {
    open();
    expect(checkedChoices()).toEqual(['Default order']);

    chooseOption('Title');
    fixture.detectChanges();
    expect(checkedChoices()).toEqual(['Title', 'Ascending']);
  });

  it('reports the picked field and direction on Save, and closes', () => {
    open();
    chooseOption('Title');
    fixture.detectChanges();
    chooseOption('Descending');
    fixture.detectChanges();
    expect(changes).toEqual([]);

    saveOptionsDialog();
    fixture.detectChanges();

    expect(changes).toEqual([{ value: 'title', direction: 'desc' }]);
    expect(optionsDialog()).toBeNull();
  });

  it('changes nothing on Cancel', () => {
    open();
    chooseOption('Title');
    fixture.detectChanges();

    cancelOptionsDialog();
    fixture.detectChanges();

    expect(changes).toEqual([]);
    expect(optionsDialog()).toBeNull();
  });

  it('reports nothing when Save keeps the same sort', () => {
    render('dueDate');
    open();
    saveOptionsDialog();

    expect(changes).toEqual([]);
  });

  it('can leave out the direction, for orders that have none', () => {
    fixture.componentRef.setInput('directional', false);
    open();
    chooseOption('Title');
    fixture.detectChanges();

    expect(checkedChoices()).toEqual(['Title']);
    saveOptionsDialog();
    expect(changes).toEqual([{ value: 'title', direction: 'asc' }]);
  });
});
