import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { StatusSettings } from './status-settings';

const URL = `${environment.apiBaseUrl}/api/statuses`;

const status = (
  id: number,
  name: string,
  category: 'todo' | 'in_progress' | 'complete',
  isDefault: boolean,
) => ({
  id,
  name,
  color: null,
  category,
  isDefault,
  sortOrder: id,
  taskCount: 0,
  isArchived: false,
  archivedAt: null,
});

const ACTIVE = [
  status(1, 'Not started', 'todo', true),
  status(2, 'Doing', 'todo', false),
  status(3, 'In progress', 'in_progress', true),
  status(4, 'Done', 'complete', true),
];

describe('StatusSettings', () => {
  let fixture: ComponentFixture<StatusSettings>;
  let http: HttpTestingController;
  let page: HTMLElement;

  const el = <T extends HTMLElement>(selector: string) => page.querySelector<T>(selector);
  const all = <T extends HTMLElement>(selector: string) => [...page.querySelectorAll<T>(selector)];
  const render = () => fixture.detectChanges();

  function flushLists(): void {
    const requests = http.match((item) => item.url === URL && item.method === 'GET');
    expect(requests.map((item) => item.request.params.get('isArchived'))).toEqual([
      'false',
      'true',
    ]);
    requests[0].flush(ACTIVE);
    requests[1].flush([status(5, 'Archived status', 'todo', false)]);
    render();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StatusSettings],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(StatusSettings);
    page = fixture.nativeElement;
    render();
  });

  afterEach(() => http.verify());

  it('shows the category and protects each category default from archiving', () => {
    flushLists();

    expect(all('.category-section h3').map((heading) => heading.textContent?.trim())).toEqual([
      'Todo',
      'In progress',
      'Complete',
    ]);
    expect(all('.category-heading .category-indicator')).toHaveLength(0);
    expect(
      all('ul[aria-label$=" statuses"] .name').map((item) => item.textContent?.trim()),
    ).toEqual(['Not started', 'Doing', 'In progress', 'Done']);
    expect(el<HTMLButtonElement>('[data-status-id="1"] button.action:last-child')?.disabled).toBe(
      true,
    );
    expect(el<HTMLButtonElement>('[data-status-id="2"] button.action:last-child')?.disabled).toBe(
      false,
    );
    expect(el('button[aria-label="Set Doing as default"]')).toBeNull();
    expect(
      all('[data-status-id="2"] button.action').some(
        (button) => button.textContent?.trim() === 'Set as default',
      ),
    ).toBe(true);
  });

  it('sets a category default and updates the list without changing other categories', () => {
    flushLists();
    el<HTMLElement>('[data-status-id="2"] button.action')!.click();
    render();

    const request = http.expectOne(`${URL}/2/default`);
    expect(request.request.method).toBe('PUT');
    request.flush({ ...ACTIVE[1], isDefault: true });
    render();

    expect(el('[data-status-id="1"]')?.textContent).not.toContain('Default');
    expect(el('[data-status-id="2"]')?.textContent).toContain('Default');
    expect(el('[data-status-id="3"]')?.textContent).toContain('Default');
  });

  it('creates a status in the selected workflow category', () => {
    flushLists();
    el<HTMLButtonElement>('button.action')!.click();
    render();
    expect(el('#new-status-color')).toBeNull();
    expect(el('.category-control .category-indicator')).toBeNull();
    const category = el<HTMLSelectElement>('#new-status-category')!;
    category.value = 'in_progress';
    category.dispatchEvent(new Event('change'));
    const name = el<HTMLInputElement>('#new-status-name')!;
    name.value = 'Waiting';
    name.dispatchEvent(new Event('input'));
    name.closest('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    render();

    const request = http.expectOne(URL);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      name: 'Waiting',
      color: null,
      category: 'in_progress',
    });
    request.flush(status(5, 'Waiting', 'in_progress', false));
    render();

    expect(
      all('ul[aria-label$=" statuses"] .name').map((item) => item.textContent?.trim()),
    ).toContain('Waiting');
    expect(el('[role="dialog"]')).toBeNull();
  });

  it('hides the color picker when editing and preserves the existing color', () => {
    const coloredStatus = { ...ACTIVE[1], color: '#54A6A1' };
    const active = ACTIVE.map((item) => (item.id === coloredStatus.id ? coloredStatus : item));
    const requests = http.match((item) => item.url === URL && item.method === 'GET');
    requests[0].flush(active);
    requests[1].flush([status(5, 'Archived status', 'todo', false)]);
    render();

    el<HTMLButtonElement>('#status-2-edit')!.click();
    render();
    expect(el('#status-2-editor-color')).toBeNull();

    const name = el<HTMLInputElement>('#status-2-editor-name')!;
    name.value = 'Doing later';
    name.dispatchEvent(new Event('input'));
    name.closest('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    render();

    const request = http.expectOne(`${URL}/2`);
    expect(request.request.body).toEqual({ name: 'Doing later', color: '#54A6A1' });
    request.flush({ ...coloredStatus, name: 'Doing later' });
    render();
  });

  it('deletes a non-default status after confirmation and keeps default statuses protected', () => {
    flushLists();
    expect(
      all<HTMLButtonElement>('[data-status-id="1"] button.action').find(
        (button) => button.textContent?.trim() === 'Delete',
      )!.disabled,
    ).toBe(true);

    all<HTMLButtonElement>('[data-status-id="2"] button.action')
      .find((button) => button.textContent?.trim() === 'Delete')!
      .click();
    render();

    el<HTMLButtonElement>('app-confirm-dialog button.confirm')!.click();
    render();

    const request = http.expectOne(`${URL}/2`);
    expect(request.request.method).toBe('DELETE');
    request.flush(null);
    render();

    expect(el('[data-status-id="2"]')).toBeNull();
    expect(el('[data-status-id="1"]')).not.toBeNull();
  });
});
