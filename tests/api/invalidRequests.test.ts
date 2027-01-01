import request from 'supertest';
import { app } from '../../src/app';
import { Movie } from '../../src/models/movie.model';
import { Review } from '../../src/models/review.model';
import { bearerToken, createReview, createUser } from '../helpers/builders';
import { clearTestDatabase, startTestDatabase, stopTestDatabase } from '../helpers/database';

type Method = 'get' | 'post' | 'patch' | 'delete';

beforeAll(startTestDatabase);
afterEach(clearTestDatabase);
afterAll(stopTestDatabase);

const movieBody = { title: 'Ghost', releaseYear: 2016, genre: ['Drama'], director: 'Someone' };
const reviewBody = { rating: 1, content: 'Ghost.' };

/** Every endpoint that needs a login, with a valid request for it. */
// Each row states its body, because Jest fills a missing value with its `done` callback.
const PROTECTED: [Method, string, object | undefined][] = [
  ['get', '/auth/me', undefined],
  ['patch', '/auth/me', { username: 'ghost' }],
  ['post', '/movies', movieBody],
  ['patch', '/movies/:movieId', { title: 'Ghost' }],
  ['delete', '/movies/:movieId', undefined],
  ['post', '/movies/:movieId/reviews', reviewBody],
  ['patch', '/reviews/:reviewId', reviewBody],
  ['delete', '/reviews/:reviewId', undefined],
];

function send(method: Method, path: string, body?: object, authorization?: string) {
  const test = request(app)[method](`/api/v1${path}`);
  if (authorization) test.set('Authorization', authorization);
  return body ? test.send(body) : test;
}

async function setUp() {
  const review = await createReview();
  const admin = await createUser({ role: 'admin' });
  const fill = (path: string) =>
    path.replace(':movieId', review.movie.toString()).replace(':reviewId', review.id);
  return { admin, fill };
}

describe('a token whose user no longer exists', () => {
  it.each(PROTECTED)('gets 401 from %s %s, and changes nothing', async (method, path, body) => {
    const { admin, fill } = await setUp();
    // An admin's token, so only the missing account can be the reason for refusing it.
    const authorization = bearerToken(admin);
    await admin.deleteOne();
    const before = [await Movie.find().lean(), await Review.find().lean()];

    const res = await send(method, fill(path), body, authorization);

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ error: { code: 'UNAUTHORIZED' } });
    expect([await Movie.find().lean(), await Review.find().lean()]).toEqual(before);
  });
});

describe('unknown query parameters', () => {
  const OTHERS: [Method, string, object | undefined][] = [
    [
      'post',
      '/auth/register',
      { username: 'dana', email: 'd@example.com', password: 'long-enough' },
    ],
    ['post', '/auth/login', { email: 'd@example.com', password: 'long-enough' }],
    ...PROTECTED,
    ['get', '/movies/:movieId', undefined],
  ];

  it.each(OTHERS)('give 400 on %s %s', async (method, path, body) => {
    const { admin, fill } = await setUp();

    const res = await send(method, `${fill(path)}?foo=1`, body, bearerToken(admin));

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({
      error: { code: 'VALIDATION_ERROR', details: [{ field: 'foo', message: 'Unknown field' }] },
    });
  });
});

describe('a null character in a movie search', () => {
  it.each(['title', 'director', 'cast'])('gives 400 for %s', async (field) => {
    const res = await request(app).get(`/api/v1/movies?${field}=a%00b`);

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
  });
});
