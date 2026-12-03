import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import {
  cancelOptionsDialog,
  checkedChoices,
  chooseOption,
  optionsChoices,
  optionsDialog,
  saveOptionsDialog,
} from '../../../../shared/testing/options-dialog';
import { ViewSwitcher, toTaskView } from './view-switcher';

describe('ViewSwitcher', () => {
  let fixture: ComponentFixture<ViewSwitcher>;

  const trigger = () =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.icon-trigger')!;
  const viewNames = () => optionsChoices().map((choice) => choice.textContent?.trim());

  function open(): void {
    trigger().click();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    await TestBed.inject(Router).navigateByUrl('/?tab=tasks&status=active');
    fixture = TestBed.createComponent(ViewSwitcher);
  });

  afterEach(() => {
    if (optionsDialog()) cancelOptionsDialog();
    fixture.destroy();
  });

  it('is an icon naming the current view, which opens a dialog of views', () => {
    fixture.componentRef.setInput('view', 'board');
    fixture.detectChanges();
    expect(trigger().getAttribute('aria-label')).toBe('View: Board');

    open();
    expect(viewNames()).toEqual(['List', 'Table', 'Board', 'Timeline']);
    expect(checkedChoices()).toEqual(['Board']);
  });

  it('switches view on Save, keeping the other parameters', async () => {
    fixture.componentRef.setInput('view', 'list');
    fixture.detectChanges();
    open();
    chooseOption('Table');
    saveOptionsDialog();
    await fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/?tab=tasks&status=active&view=table');
    expect(optionsDialog()).toBeNull();
  });

  it('stays on the same view on Cancel', async () => {
    fixture.componentRef.setInput('view', 'list');
    fixture.detectChanges();
    open();
    chooseOption('Board');
    cancelOptionsDialog();
    await fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/?tab=tasks&status=active');
  });

  it('can use another parameter name and offer fewer views', async () => {
    fixture.componentRef.setInput('view', 'list');
    fixture.componentRef.setInput('param', 'taskView');
    fixture.componentRef.setInput('views', ['timeline', 'list', 'board']);
    fixture.detectChanges();
    open();

    // Always in the usual order, whatever order the page lists them in.
    expect(viewNames()).toEqual(['List', 'Board', 'Timeline']);
    chooseOption('Timeline');
    saveOptionsDialog();
    await fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/?tab=tasks&status=active&taskView=timeline');
  });

  it('reads the selected view from a parameter', () => {
    expect([null, 'list', 'board', 'timeline', 'table', 'x'].map(toTaskView)).toEqual([
      'list',
      'list',
      'board',
      'timeline',
      'table',
      'list',
    ]);
  });
});
