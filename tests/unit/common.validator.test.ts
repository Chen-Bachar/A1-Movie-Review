import {
  movieIdParamsSchema,
  paginationSchema,
  reviewIdParamsSchema,
} from '../../src/validators/common.validator';

describe('id parameters', () => {
  const id = '676c0a1f2b3c4d5e6f708091';

  it('accept a 24-character hexadecimal id', () => {
    expect(movieIdParamsSchema.parse({ movieId: id })).toEqual({ movieId: id });
    expect(reviewIdParamsSchema.parse({ reviewId: id })).toEqual({ reviewId: id });
  });

  it.each(['123', `${id}0`, 'z'.repeat(24), 'twelve-chars', ''])('reject %j', (value) => {
    expect(movieIdParamsSchema.safeParse({ movieId: value }).success).toBe(false);
    expect(reviewIdParamsSchema.safeParse({ reviewId: value }).success).toBe(false);
  });
});

describe('paginationSchema', () => {
  it('defaults to page 1 with 10 items', () => {
    expect(paginationSchema.parse({})).toEqual({ page: 1, limit: 10 });
  });

  it('converts text to numbers and accepts the largest limit', () => {
    expect(paginationSchema.parse({ page: '3', limit: '100' })).toEqual({ page: 3, limit: 100 });
  });

  it.each([
    { page: '0' },
    { page: '-1' },
    { page: '1.5' },
    { page: '' },
    { page: 'abc' },
    { page: '99999999999999999999' },
    { page: ['1', '2'] },
    { limit: '0' },
    { limit: '101' },
    { size: '10' },
  ])('rejects %j', (query) => {
    expect(paginationSchema.safeParse(query).success).toBe(false);
  });
});
