import type { ZodType } from 'zod';
import { createMovieSchema, updateMovieSchema } from '../../src/validators/movie.validator';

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
