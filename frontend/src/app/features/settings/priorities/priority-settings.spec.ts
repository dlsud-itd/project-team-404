import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { ToastService } from '../../../shared/services/toast.service';
import { PrioritiesStore, REORDER_FAILED_MESSAGE } from '../state/priorities.store';
import { PrioritySettings } from './priority-settings';
import { optionsInput, saveOptionsDialog } from '../../../shared/testing/options-dialog';

const URL = `${environment.apiBaseUrl}/api/priorities`;

const LEVELS = [
  { id: 11, name: 'Low', color: '#6E9F79', sortOrder: 0, isDefault: false, taskCount: 2 },
  { id: 12, name: 'Medium', color: '#D59B38', sortOrder: 1, isDefault: true, taskCount: 5 },
  { id: 13, name: 'High', color: '#D84A4A', sortOrder: 2, isDefault: false, taskCount: 1 },
];

describe('PrioritySettings', () => {
  let fixture: ComponentFixture<PrioritySettings>;
  let http: HttpTestingController;
  let page: HTMLElement;

  const el = <T extends HTMLElement>(selector: string) => page.querySelector<T>(selector);
  const all = <T extends HTMLElement>(selector: string) => [...page.querySelectorAll<T>(selector)];
  const text = (selector: string) => el(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const names = () => all('ul[aria-label="Priority levels"] .name').map((n) => n.textContent);
  const byLabel = (label: string) => el<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
  const render = () => fixture.detectChanges();

  function type(selector: string, value: string): void {
    const input = el<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    render();
  }

  function submit(selector: string): void {
    el(selector)!
      .closest('form')!
      .dispatchEvent(new Event('submit', { cancelable: true }));
    render();
  }

  function open(levels: object[] = LEVELS): void {
    fixture = TestBed.createComponent(PrioritySettings);
    page = fixture.nativeElement;
    render();
    http.expectOne(URL).flush(levels);
    render();
  }

  /** Opens the sort dialog, picks a field (and a direction) and saves. */
  async function sortBy(label: string, direction?: 'Ascending' | 'Descending'): Promise<void> {
    el<HTMLButtonElement>('app-sort-menu .icon-trigger')!.click();
    render();
    const input = optionsInput(label);
    expect(input, `sort option ${label}`).toBeTruthy();
    input!.click();
    render();
    if (direction) optionsInput(direction)!.click();
    saveOptionsDialog();
    await fixture.whenStable();
    render();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PrioritySettings],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists the levels in order with color, name, task count and a Default badge', () => {
    open();

    expect(names()).toEqual(['Low', 'Medium', 'High']);
    const rows = all('ul[aria-label="Priority levels"] li.row');
    // The swatch shows the color tasks get: standard names use the shared priority palette.
    expect(rows[0].querySelector<HTMLElement>('.swatch')!.style.backgroundColor).toBe(
      'var(--priority-low-accent)',
    );
    expect(rows.map((row) => row.querySelector('.count')?.textContent)).toEqual([
      '2 tasks',
      '5 tasks',
      '1 task',
    ]);
    expect(rows.map((row) => row.querySelector('.badge')?.textContent ?? null)).toEqual([
      null,
      'Default',
      null,
    ]);
    expect(rows[0].querySelector('.handle')).toBeTruthy();
    // The default level has no Set as default action.
    expect(el('button[aria-label="Set Medium as default"]')).toBeNull();
  });

  it('shows the built-in levels read-only, with a retry, when loading fails', () => {
    fixture = TestBed.createComponent(PrioritySettings);
    page = fixture.nativeElement;
    render();
    expect(text('[role="status"]')).toBe('Loading priorities…');
    http.expectOne(URL).flush(null, { status: 404, statusText: 'Not Found' });
    render();

    expect(text('[role="alert"]')).toContain("Couldn't load your priority levels.");
    expect(names()).toEqual(['High', 'Medium', 'Low']);
    expect(el('section.create')).toBeNull();
    expect(el('button[aria-label^="Move"]')).toBeNull();
    expect(el('button[aria-label^="Delete"]')).toBeNull();

    el<HTMLButtonElement>('[role="alert"] button')!.click();
    http.expectOne(URL).flush(LEVELS);
    render();
    expect(el('[role="alert"]')).toBeNull();
    expect(names()).toEqual(['Low', 'Medium', 'High']);
  });

  it('picks the color from a fixed palette, not a color wheel', () => {
    open();
    el<HTMLButtonElement>('button.action')!.click();
    render();
    expect(el('input[type="color"]')).toBeNull();

    const trigger = el<HTMLButtonElement>('#new-priority-color')!;
    expect(trigger.getAttribute('aria-label')).toBe('Priority color: Teal');
    trigger.click();
    render();
    expect(document.querySelectorAll('.palette button.option')).toHaveLength(20);
    el<HTMLButtonElement>('.palette [data-color="#B8255F"]')!.click();
    render();
    expect(el('.palette')).toBeNull();
    expect(trigger.getAttribute('aria-label')).toBe('Priority color: Berry');

    type('#new-priority-name', 'Urgent');
    submit('#new-priority-name');
    const req = http.expectOne(URL);
    expect(req.request.body).toEqual({ name: 'Urgent', color: '#B8255F' });
    req.flush(
      { id: 14, name: 'Urgent', color: '#B8255F', sortOrder: 3, isDefault: false, taskCount: 0 },
      { status: 201, statusText: 'Created' },
    );
    render();
  });

  it('creates a level in the modal, checking duplicate names live', () => {
    open();
    el<HTMLButtonElement>('button.action')!.click();
    render();
    type('#new-priority-name', 'high');
    expect(text('#new-priority-status')).toBe('Priority “high” already exists.');

    type('#new-priority-name', 'Urgent');
    submit('#new-priority-name');
    const req = http.expectOne(URL);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ name: 'Urgent', color: '#158FAD' });
    req.flush(
      { id: 14, name: 'Urgent', color: '#54A6A1', sortOrder: 3, isDefault: false, taskCount: 0 },
      { status: 201, statusText: 'Created' },
    );
    render();

    expect(names()).toEqual(['Low', 'Medium', 'High', 'Urgent']);
    expect(el('[role="dialog"]')).toBeNull();
    expect(TestBed.inject(ToastService).toasts()[0]).toEqual(
      expect.objectContaining({ kind: 'info', message: 'Priority “Urgent” created' }),
    );
  });

  it('edits a level inline', () => {
    open();
    byLabel('Edit High').click();
    render();
    expect(el<HTMLInputElement>('#priority-13-editor-name')!.value).toBe('High');

    type('#priority-13-editor-name', 'Critical');
    submit('#priority-13-editor-name');
    const req = http.expectOne(`${URL}/13`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ name: 'Critical', color: '#D84A4A' });
    req.flush({ ...LEVELS[2], name: 'Critical' });
    render();

    expect(names()).toEqual(['Low', 'Medium', 'Critical']);
    expect(el('#priority-13-editor-name')).toBeNull();
  });

  it('sets a level as the default', () => {
    open();
    byLabel('Set High as default').click();
    const req = http.expectOne(`${URL}/13/default`);
    expect(req.request.method).toBe('PUT');
    req.flush({ id: 13, isDefault: true });
    render();

    const badges = all('ul[aria-label="Priority levels"] li.row').map(
      (row) => row.querySelector('.badge')?.textContent ?? null,
    );
    expect(badges).toEqual([null, null, 'Default']);
    expect(byLabel('Set Medium as default')).toBeTruthy();
  });

  /** A drop from the drag list: the level at `from` dragged to `to`. */
  function dragLevel(from: number, to: number): void {
    (
      fixture.componentInstance as unknown as {
        drop(event: { previousIndex: number; currentIndex: number }): void;
      }
    ).drop({ previousIndex: from, currentIndex: to });
    render();
  }

  it('reorders by dragging and keeps the new order everywhere', () => {
    open();
    dragLevel(2, 1); // High up one place.
    expect(names()).toEqual(['Low', 'High', 'Medium']);
    expect(
      TestBed.inject(PrioritiesStore)
        .levels()
        .map((l) => l.name),
    ).toEqual(['Low', 'High', 'Medium']);
    expect(text('[aria-live="polite"].visually-hidden')).toBe('High moved to position 2 of 3.');

    const req = http.expectOne(`${URL}/reorder`);
    expect(req.request.body).toEqual({ priorityIds: [11, 13, 12] });
    req.flush({ priorityIds: [11, 13, 12] });
  });

  it('sorts by name in either direction and disables custom ordering until selected', async () => {
    open();
    await sortBy('Name');

    expect(names()).toEqual(['High', 'Low', 'Medium']);
    expect(el('li[data-priority-id="11"] .handle')).toBeNull();
    http.expectNone(`${URL}/reorder`);

    await sortBy('Name', 'Descending');
    expect(names()).toEqual(['Medium', 'Low', 'High']);

    await sortBy('Custom');
    expect(names()).toEqual(['Low', 'Medium', 'High']);
  });

  it('does not reorder with Alt+Up or Alt+Down; dragging is the way', () => {
    open();
    const handle = el<HTMLButtonElement>('li[data-priority-id="11"] .handle')!;
    for (const key of ['ArrowDown', 'ArrowUp']) {
      handle.dispatchEvent(new KeyboardEvent('keydown', { key, altKey: true, bubbles: true }));
    }
    render();
    expect(names()).toEqual(['Low', 'Medium', 'High']);
    http.expectNone(`${URL}/reorder`);
    expect(el('li[aria-keyshortcuts]')).toBeNull();
    expect(handle.hasAttribute('title')).toBe(false);
    expect(text('.intro')).not.toContain('Alt');
  });

  it('rolls the order back with an error toast when saving it fails', () => {
    open();
    dragLevel(0, 1); // Low down one place.
    expect(names()).toEqual(['Medium', 'Low', 'High']);

    http.expectOne(`${URL}/reorder`).flush(null, { status: 500, statusText: 'Server Error' });
    render();
    expect(names()).toEqual(['Low', 'Medium', 'High']);
    expect(TestBed.inject(ToastService).toasts()).toEqual([
      expect.objectContaining({ kind: 'error', message: REORDER_FAILED_MESSAGE }),
    ]);
  });

  it('reorders by drag and drop', () => {
    open();
    (
      fixture.componentInstance as unknown as {
        drop(event: { previousIndex: number; currentIndex: number }): void;
      }
    ).drop({ previousIndex: 0, currentIndex: 2 });
    render();
    expect(names()).toEqual(['Medium', 'High', 'Low']);
    http.expectOne(`${URL}/reorder`).flush({ priorityIds: [12, 13, 11] });
  });

  it('archives a level instead of deleting it, with an Undo toast', () => {
    open();
    expect(byLabel('Delete Low')).toBeTruthy();

    byLabel('Archive Low').click();
    render();
    expect(names()).toEqual(['Medium', 'High']);

    const req = http.expectOne(`${URL}/11/archive`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ isArchived: true });
    req.flush({ ...LEVELS[0], isArchived: true, archivedAt: '2026-11-27T00:00:00.000Z' });

    const toast = TestBed.inject(ToastService).toasts()[0];
    expect(toast).toEqual(
      expect.objectContaining({ message: 'Priority “Low” archived', kind: 'warning' }),
    );

    toast.action!.run();
    render();
    expect(names()).toEqual(['Low', 'Medium', 'High']);
    http.expectOne(`${URL}/11/archive`).flush({ ...LEVELS[0], isArchived: false });
  });

  it('restores a level in the list when archiving fails', () => {
    open();
    byLabel('Archive High').click();
    http.expectOne(`${URL}/13/archive`).flush(null, { status: 500, statusText: 'Server Error' });
    render();

    expect(names()).toEqual(['Low', 'Medium', 'High']);
    expect(TestBed.inject(ToastService).toasts()).toEqual([
      expect.objectContaining({ kind: 'error' }),
    ]);
  });

  it('deletes a level after confirmation and reassigns its tasks to the default', () => {
    open();
    expect(byLabel('Archive Low')).toBeTruthy();

    byLabel('Delete Low').click();
    render();
    const dialog = el('[role="alertdialog"]')!;
    expect(dialog.textContent).toContain('Delete priority “Low”?');
    expect(dialog.textContent).toContain('Medium');

    el<HTMLButtonElement>('[role="alertdialog"] .confirm')!.click();
    render();

    const req = http.expectOne((r) => r.url === `${URL}/11` && r.method === 'DELETE');
    expect(req.request.params.get('reassignTo')).toBe('12');
    req.flush({ deletedId: 11, reassignedTo: 12, tasksReassigned: 2 });
    render();

    expect(names()).toEqual(['Medium', 'High']);
    expect(TestBed.inject(ToastService).toasts()[0]).toEqual(
      expect.objectContaining({ message: 'Priority “Low” deleted', kind: 'danger' }),
    );
  });

  it('keeps the dialog open with an error when deleting fails', () => {
    open();
    byLabel('Delete High').click();
    render();
    el<HTMLButtonElement>('[role="alertdialog"] .confirm')!.click();
    http
      .expectOne((r) => r.url === `${URL}/13` && r.method === 'DELETE')
      .flush(null, { status: 500, statusText: 'Server Error' });
    render();

    expect(names()).toEqual(['Low', 'Medium', 'High']);
    expect(el('[role="alertdialog"] .error')?.textContent).toContain("Couldn't delete “High”");
  });

  it('does not allow archiving or deleting the default level', () => {
    open();
    const archiveDefault = byLabel('Archive Medium');
    expect(archiveDefault.disabled).toBe(true);
    expect(archiveDefault.hasAttribute('title')).toBe(false);
    const deleteDefault = byLabel('Delete Medium');
    expect(deleteDefault.disabled).toBe(true);
  });

  it('keeps archived levels out of the list and after the others when reordering', () => {
    open([
      ...LEVELS,
      { id: 14, name: 'Someday', color: null, sortOrder: 3, isDefault: false, isArchived: true },
    ]);
    expect(names()).toEqual(['Low', 'Medium', 'High']);

    dragLevel(0, 1); // Low down one place.
    const req = http.expectOne(`${URL}/reorder`);
    expect(req.request.body).toEqual({ priorityIds: [12, 11, 13, 14] });
    req.flush({ priorityIds: [12, 11, 13, 14] });
  });
});
