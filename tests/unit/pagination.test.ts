import { buildPaginationMeta } from '../../src/utils/pagination';

describe('buildPaginationMeta', () => {
  it.each([
    [0, 0],
    [1, 1],
    [10, 1],
    [11, 2],
    [42, 5],
  ])('with %i records and a limit of 10 gives %i pages', (total, totalPages) => {
    expect(buildPaginationMeta({ page: 1, limit: 10 }, total)).toEqual({
      page: 1,
      limit: 10,
      total,
      totalPages,
    });
  });

  it('keeps the real totals on a page past the end', () => {
    expect(buildPaginationMeta({ page: 9, limit: 10 }, 42)).toEqual({
      page: 9,
      limit: 10,
      total: 42,
      totalPages: 5,
    });
  });
});
