import { describe, expect, it } from 'vitest';
import { listProjectsQueryValidator } from './list-projects-query.validator';

describe('listProjectsQueryValidator', () => {
  it('parses favorite, archive, sort, and limit filters', () => {
    expect(
      listProjectsQueryValidator.parse({
        isFavorite: 'true',
        isArchived: 'false',
        orderBy: 'name',
        orderDirection: 'desc',
        limit: '10',
      })
    ).toEqual({
      isFavorite: true,
      isArchived: false,
      orderBy: 'name',
      orderDirection: 'desc',
      limit: 10,
    });
  });

  it('keeps archive filtering optional', () => {
    expect(listProjectsQueryValidator.parse({})).toEqual({});
    expect(listProjectsQueryValidator.parse({ isArchived: 'true' })).toEqual({
      isArchived: true,
    });
  });

  it.each([
    ['isFavorite', { isFavorite: 'yes' }],
    ['isArchived', { isArchived: 'yes' }],
    ['orderBy', { orderBy: 'random' }],
    ['orderDirection', { orderDirection: 'sideways' }],
    ['limit zero', { limit: '0' }],
    ['limit over maximum', { limit: '101' }],
    ['limit non-integer', { limit: '1.5' }],
    ['unexpected parameter', { unsupported: 'value' }],
  ])('rejects invalid %s values', (_name, query) => {
    expect(listProjectsQueryValidator.safeParse(query).success).toBe(false);
  });
});
