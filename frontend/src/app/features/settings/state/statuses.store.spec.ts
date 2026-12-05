import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { StatusSetting } from '../types/settings.types';
import { StatusesStore } from './statuses.store';

const status = (
  id: number,
  name: string,
  category: StatusSetting['category'],
  isDefault = false,
): Partial<StatusSetting> => ({ id, name, color: null, category, isDefault, sortOrder: id });

describe('StatusesStore', () => {
  let store: StatusesStore;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    store = TestBed.inject(StatusesStore);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function load(statuses: Partial<StatusSetting>[]): void {
    store.ensureLoaded().subscribe();
    http.expectOne((request) => request.url.endsWith('/api/statuses')).flush(statuses);
  }

  it('gives the default status of each category', () => {
    load([
      status(1, 'Backlog', 'todo'),
      status(2, 'Not started', 'todo', true),
      status(3, 'In progress', 'in_progress', true),
      status(4, 'Done', 'complete', true),
    ]);

    expect(store.defaultFor('todo')?.name).toBe('Not started');
    expect(store.defaultFor('in_progress')?.name).toBe('In progress');
    expect(store.defaultFor('complete')?.name).toBe('Done');
  });

  it('falls back to the first status of a category without a default', () => {
    load([status(5, 'Doing', 'in_progress'), status(6, 'Reviewing', 'in_progress')]);

    expect(store.defaultFor('in_progress')?.name).toBe('Doing');
    expect(store.defaultFor('complete')).toBeUndefined();
  });

  it('loads once, and again after being invalidated', () => {
    load([status(1, 'Not started', 'todo', true)]);
    store.ensureLoaded().subscribe();
    http.expectNone((request) => request.url.endsWith('/api/statuses'));

    store.invalidate();
    load([status(1, 'To do', 'todo', true)]);
    expect(store.defaultFor('todo')?.name).toBe('To do');
  });
});
