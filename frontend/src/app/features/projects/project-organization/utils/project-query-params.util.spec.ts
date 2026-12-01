import { convertToParamMap } from '@angular/router';
import type { Project } from '../../shared/types/project.types';
import {
  DEFAULT_PROJECT_QUERY,
  activeProjectFilterCount,
  applyProjectQuery,
  projectQueryFromParams,
  projectQueryToParams,
  type ProjectQuery,
} from './project-query-params.util';

const base: Project = {
  projectId: 1,
  name: 'Inbox',
  description: null,
  color: null,
  isInbox: true,
  isFavorite: false,
  isArchived: false,
  sortOrder: 0,
};
const project = (changes: Partial<Project>): Project => ({ ...base, isInbox: false, ...changes });
const INBOX = base;
const ALPHA = project({
  projectId: 10,
  name: 'alpha',
  color: '#2563eb',
  sortOrder: 2,
  createdAt: '2026-10-03T00:00:00Z',
  updatedAt: '2026-11-01T00:00:00Z',
});
const BETA = project({
  projectId: 11,
  name: 'Beta',
  isFavorite: true,
  sortOrder: 1,
  createdAt: '2026-10-01T00:00:00Z',
});
const GAMMA = project({
  projectId: 12,
  name: 'Gamma',
  color: '#D9F2FF',
  isArchived: true,
  sortOrder: 0,
  createdAt: '2026-10-02T00:00:00Z',
});
const ALL = [GAMMA, ALPHA, INBOX, BETA];

const query = (changes: Partial<ProjectQuery> = {}): ProjectQuery => ({
  ...DEFAULT_PROJECT_QUERY,
  ...changes,
});
const names = (projects: Project[]) => projects.map((p) => p.name);

describe('project query params', () => {
  it('round-trips a query through the URL and drops defaults', () => {
    const original = query({
      favorites: true,
      archived: true,
      orderBy: 'name',
      orderDirection: 'desc',
    });
    const params = projectQueryToParams(original);

    expect(params).toEqual({
      favorites: 'true',
      archived: 'true',
      sort: 'name',
      dir: 'desc',
    });
    expect(projectQueryFromParams(convertToParamMap(params))).toEqual(original);
    expect(
      Object.values(projectQueryToParams(DEFAULT_PROJECT_QUERY)).every((v) => v === null),
    ).toBe(true);
  });

  it('ignores malformed and removed color values', () => {
    expect(
      projectQueryFromParams(
        convertToParamMap({ favorites: 'yes', color: '#abc', sort: 'size', dir: 'desc' }),
      ),
    ).toEqual(DEFAULT_PROJECT_QUERY);
  });

  it('counts filters but not the sort', () => {
    expect(activeProjectFilterCount(query({ orderBy: 'name' }))).toBe(0);
    expect(activeProjectFilterCount(query({ favorites: true }))).toBe(1);
  });
});

describe('applyProjectQuery', () => {
  it('shows active projects, including the Inbox, in custom order', () => {
    expect(names(applyProjectQuery(ALL, query()))).toEqual(['Inbox', 'Beta', 'alpha']);
  });

  it('filters by favorite and archived', () => {
    expect(names(applyProjectQuery(ALL, query({ favorites: true })))).toEqual(['Beta']);
    expect(names(applyProjectQuery(ALL, query({ archived: true })))).toEqual(['Gamma']);
  });

  it('sorts by name without regard to case', () => {
    expect(names(applyProjectQuery(ALL, query({ orderBy: 'name' })))).toEqual([
      'Inbox',
      'alpha',
      'Beta',
    ]);
    expect(
      names(applyProjectQuery(ALL, query({ orderBy: 'name', orderDirection: 'desc' }))),
    ).toEqual(['Inbox', 'Beta', 'alpha']);
  });

  it('sorts by date with missing dates last in either direction', () => {
    expect(names(applyProjectQuery(ALL, query({ orderBy: 'createdAt' })))).toEqual([
      'Inbox',
      'Beta',
      'alpha',
    ]);
    expect(names(applyProjectQuery(ALL, query({ orderBy: 'updatedAt' })))).toEqual([
      'Inbox',
      'alpha',
      'Beta',
    ]);
    expect(
      names(applyProjectQuery(ALL, query({ orderBy: 'updatedAt', orderDirection: 'desc' }))),
    ).toEqual(['Inbox', 'alpha', 'Beta']);
  });
});
