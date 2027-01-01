import { createReviewSchema, updateReviewSchema } from '../../src/validators/review.validator';

const validReview = { rating: 5, content: 'Thoughtful and beautifully shot.' };

/** The fields that were reported as invalid, or an empty list when the review is valid. */
function invalidFields(body: unknown) {
  return createReviewSchema.safeParse(body).error?.issues.map((issue) => issue.path[0]) ?? [];
}

describe('createReviewSchema', () => {
  it('accepts a valid review', () => {
    expect(createReviewSchema.parse(validReview)).toEqual(validReview);
  });

  it('trims the content', () => {
    expect(createReviewSchema.parse({ ...validReview, content: ' Good. ' }).content).toBe('Good.');
  });

  it('rejects a missing rating', () => {
    expect(invalidFields({ content: validReview.content })).toEqual(['rating']);
  });

  it('rejects a missing content', () => {
    expect(invalidFields({ rating: validReview.rating })).toEqual(['content']);
  });

  it.each([1, 2, 3, 4, 5])('accepts the rating %d', (rating) => {
    expect(invalidFields({ ...validReview, rating })).toEqual([]);
  });

  it.each([0, 6, -1, 3.5, '5', null])('rejects the rating %j', (rating) => {
    expect(invalidFields({ ...validReview, rating })).toEqual(['rating']);
  });

  it('explains the rating rule', () => {
    const result = createReviewSchema.safeParse({ ...validReview, rating: 6 });

    expect(result.error?.issues[0]?.message).toBe('Rating must be a whole number from 1 to 5');
  });

  it.each([
    ['1 character', 'a'],
    ['2000 characters', 'a'.repeat(2000)],
    ['2000 characters after trimming', ` ${'a'.repeat(2000)} `],
  ])('accepts content of %s', (_case, content) => {
    expect(invalidFields({ ...validReview, content })).toEqual([]);
  });

  it.each([
    ['empty', ''],
    ['only spaces', '   '],
    ['only line breaks', '\n\t\n'],
    ['over 2000 characters', 'a'.repeat(2001)],
    ['not text', 123],
  ])('rejects content that is %s', (_case, content) => {
    expect(invalidFields({ ...validReview, content })).toEqual(['content']);
  });

  it.each(['user', 'movie', 'id'])('rejects the unknown field %s', (field) => {
    const body = { ...validReview, [field]: '676c0a1f2b3c4d5e6f708091' };

    expect(createReviewSchema.safeParse(body).success).toBe(false);
  });
});

describe('updateReviewSchema', () => {
  it.each([{ rating: 4 }, { content: 'Better the second time.' }, validReview])(
    'accepts %j, and adds no other fields',
    (body) => {
      expect(updateReviewSchema.parse(body)).toEqual(body);
    },
  );

  it.each([
    ['an empty body', {}],
    ['a rating that breaks the rules', { rating: 6 }],
    ['content of only spaces', { content: '   ' }],
    ['null', { rating: 4, content: null }],
    ['an unknown field', { rating: 4, movie: '676c0b2f2b3c4d5e6f708092' }],
  ])('rejects %s', (_case, body) => {
    expect(updateReviewSchema.safeParse(body).success).toBe(false);
  });
});
