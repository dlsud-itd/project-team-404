import { describe, expect, it } from 'vitest';
import { overdueQueryValidator } from './overdue-query.validator';

describe('overdueQueryValidator', () => {
  it('accepts a query with no values', () => {
    expect(overdueQueryValidator.parse({})).toEqual({});
  });

  it('accepts an ISO timestamp to calculate overdue tasks against', () => {
    expect(
      overdueQueryValidator.parse({ asOf: '2026-12-05T05:05:25.419Z' })
    ).toEqual({ asOf: '2026-12-05T05:05:25.419Z' });
  });

  it.each([
    { days: '0' },
    { deadline: 'yesterday' },
    { extra: 'true' },
    { asOf: 'yesterday' },
  ])('rejects unsupported query values %#', (query) => {
    expect(overdueQueryValidator.safeParse(query).success).toBe(false);
  });
});
