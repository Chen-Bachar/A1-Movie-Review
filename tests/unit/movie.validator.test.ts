import type { ZodType } from 'zod';
import {
  createMovieSchema,
  listMoviesQuerySchema,
  updateMovieSchema,
} from '../../src/validators/movie.validator';

const validMovie = {
  title: 'Arrival',
  releaseYear: 2016,
  genre: ['Drama', 'Sci-Fi'],
  director: 'Denis Villeneuve',
  cast: ['Amy Adams', 'Jeremy Renner'],
  description: 'A linguist works to communicate with alien visitors.',
};

const currentYear = new Date().getUTCFullYear();

const VALID_VALUES: [string, unknown][] = [
  ['title', 'a'],
  ['title', 'a'.repeat(200)],
  ['releaseYear', 1],
  ['releaseYear', currentYear],
  ['genre', ['Drama']],
  ['genre', ['Action', 'Comedy', 'Crime', 'Drama', 'War']],
  ['director', 'a'],
  ['director', 'a'.repeat(100)],
  ['cast', []],
  ['cast', Array.from({ length: 50 }, (_, index) => `Actor ${index}`)],
  ['cast', ['a'.repeat(100)]],
  ['description', ''],
  ['description', 'a'.repeat(2000)],
];

const INVALID_VALUES: [string, unknown][] = [
  ['title', ''],
  ['title', '   '],
  ['title', 'a'.repeat(201)],
  ['title', 5],
  ['title', null],
  ['releaseYear', ''],
  ['releaseYear', 0],
  ['releaseYear', -1],
  ['releaseYear', 2016.5],
  ['releaseYear', currentYear + 1],
  ['releaseYear', '2016'],
  ['releaseYear', null],
  ['genre', []],
  ['genre', ['Action', 'Comedy', 'Crime', 'Drama', 'War', 'Horror']],
  ['genre', ['Drama', 'Drama']],
  ['genre', ['Unknown']],
  ['genre', ['drama']],
  ['genre', 'Drama'],
  ['genre', null],
  ['director', ''],
  ['director', '   '],
  ['director', 'a'.repeat(101)],
  ['director', 5],
  ['director', null],
  ['cast', Array.from({ length: 51 }, (_, index) => `Actor ${index}`)],
  ['cast', ['']],
  ['cast', ['   ']],
  ['cast', ['a'.repeat(101)]],
  ['cast', [5]],
  ['cast', 'Amy Adams'],
  ['cast', null],
  ['description', 'a'.repeat(2001)],
  ['description', 5],
  ['description', null],
];

const UNKNOWN_FIELDS = ['createdBy', 'id', 'averageRating', 'reviewCount', 'rating'];

/** The fields that have problems, each listed once. */
function invalidFields(schema: ZodType, body: unknown): unknown[] {
  const issues = schema.safeParse(body).error?.issues ?? [];
  return [...new Set(issues.map((issue) => issue.path[0]))];
}

describe('createMovieSchema', () => {
  it('accepts a complete movie', () => {
    expect(createMovieSchema.parse(validMovie)).toEqual(validMovie);
  });

  it('makes cast and description optional, with empty defaults', () => {
    const { title, releaseYear, genre, director } = validMovie;

    expect(createMovieSchema.parse({ title, releaseYear, genre, director })).toEqual({
      title,
      releaseYear,
      genre,
      director,
      cast: [],
      description: '',
    });
  });

  it.each(['title', 'releaseYear', 'genre', 'director'])('requires %s', (field) => {
    const body = Object.fromEntries(Object.entries(validMovie).filter(([key]) => key !== field));

    expect(invalidFields(createMovieSchema, body)).toEqual([field]);
  });

  it.each(VALID_VALUES)('accepts a valid %s (case %#)', (field, value) => {
    expect(createMovieSchema.parse({ ...validMovie, [field]: value })).toEqual({
      ...validMovie,
      [field]: value,
    });
  });

  it.each(INVALID_VALUES)('rejects an invalid %s (case %#)', (field, value) => {
    expect(invalidFields(createMovieSchema, { ...validMovie, [field]: value })).toEqual([field]);
  });

  it('trims text before checking its length', () => {
    const movie = createMovieSchema.parse({
      ...validMovie,
      title: ` ${'a'.repeat(200)} `,
      director: ' Denis Villeneuve ',
      cast: [' Amy Adams '],
      description: ' About aliens. ',
    });

    expect(movie).toMatchObject({
      title: 'a'.repeat(200),
      director: 'Denis Villeneuve',
      cast: ['Amy Adams'],
      description: 'About aliens.',
    });
  });

  it('reads the current year on each request', () => {
    jest.useFakeTimers({ now: new Date('2030-06-01T00:00:00Z') });
    try {
      expect(createMovieSchema.safeParse({ ...validMovie, releaseYear: 2030 }).success).toBe(true);
      expect(createMovieSchema.safeParse({ ...validMovie, releaseYear: 2031 }).success).toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });

  it.each(UNKNOWN_FIELDS)('rejects the unknown field %s', (field) => {
    expect(createMovieSchema.safeParse({ ...validMovie, [field]: 'x' }).success).toBe(false);
  });

  it.each([undefined, null, [], 'text'])('rejects a body that is not an object (%j)', (body) => {
    expect(createMovieSchema.safeParse(body).success).toBe(false);
  });
});

describe('updateMovieSchema', () => {
  it('rejects an empty body', () => {
    expect(updateMovieSchema.safeParse({}).success).toBe(false);
  });

  it.each(Object.entries(validMovie))('accepts %s alone and adds no defaults', (field, value) => {
    expect(updateMovieSchema.parse({ [field]: value })).toStrictEqual({ [field]: value });
  });

  it.each(VALID_VALUES)('accepts a valid %s (case %#)', (field, value) => {
    expect(updateMovieSchema.parse({ [field]: value })).toStrictEqual({ [field]: value });
  });

  it.each(INVALID_VALUES)('rejects an invalid %s (case %#)', (field, value) => {
    expect(invalidFields(updateMovieSchema, { [field]: value })).toEqual([field]);
  });

  it.each(UNKNOWN_FIELDS)('rejects the unknown field %s', (field) => {
    expect(updateMovieSchema.safeParse({ title: 'Arrival', [field]: 'x' }).success).toBe(false);
  });
});

describe('listMoviesQuerySchema', () => {
  const defaults = { page: 1, limit: 10, sortBy: 'createdAt', order: 'desc' };

  it('applies the defaults', () => {
    expect(listMoviesQuerySchema.parse({})).toStrictEqual(defaults);
  });

  it('accepts every parameter and converts the numbers', () => {
    const query = {
      title: ' Arr ',
      genre: 'Sci-Fi',
      director: 'Villeneuve',
      cast: 'Amy',
      yearFrom: '2010',
      yearTo: '2020',
      minRating: '3.5',
      sortBy: 'averageRating',
      order: 'asc',
      page: '2',
      limit: '100',
    };

    expect(listMoviesQuerySchema.parse(query)).toStrictEqual({
      ...query,
      title: 'Arr',
      yearFrom: 2010,
      yearTo: 2020,
      minRating: 3.5,
      page: 2,
      limit: 100,
    });
  });

  it.each([
    { yearFrom: '0' },
    { yearFrom: '2016', yearTo: '2016' },
    { yearTo: '3000' },
    { minRating: '1' },
    { minRating: '5' },
    { title: 'a'.repeat(100) },
    { sortBy: 'title' },
    { sortBy: 'releaseYear' },
    { sortBy: 'reviewCount' },
  ])('accepts %j', (query) => {
    expect(listMoviesQuerySchema.safeParse(query).success).toBe(true);
  });

  it.each([
    ['limit', { limit: '101' }],
    ['page', { page: '0' }],
    ['yearTo', { yearFrom: '2020', yearTo: '2010' }],
    ['yearFrom', { yearFrom: '-1' }],
    ['yearTo', { yearTo: '-1' }],
    ['yearFrom', { yearFrom: '2016.5' }],
    ['yearFrom', { yearFrom: '' }],
    ['minRating', { minRating: '0.9' }],
    ['minRating', { minRating: '5.1' }],
    ['minRating', { minRating: '' }],
    ['minRating', { minRating: 'abc' }],
    ['title', { title: '   ' }],
    ['director', { director: 'a'.repeat(101) }],
    ['cast', { cast: '' }],
    ['genre', { genre: 'drama' }],
    ['sortBy', { sortBy: 'director' }],
    ['order', { order: 'up' }],
  ])('rejects an invalid %s (%j)', (field, query) => {
    expect(invalidFields(listMoviesQuerySchema, query)).toEqual([field]);
  });

  it.each(['title', 'genre', 'director', 'cast', 'yearFrom', 'minRating', 'sortBy', 'page'])(
    'rejects a repeated %s',
    (field) => {
      const value = { genre: 'Drama', sortBy: 'title' }[field] ?? '2';

      expect(invalidFields(listMoviesQuerySchema, { [field]: [value, value] })).toEqual([field]);
    },
  );

  it.each(['title', 'director', 'cast'])('rejects a null character in %s', (field) => {
    expect(invalidFields(listMoviesQuerySchema, { [field]: 'a\0b' })).toEqual([field]);
  });

  it('rejects unknown parameters', () => {
    expect(listMoviesQuerySchema.safeParse({ year: '2016' }).success).toBe(false);
  });
});
