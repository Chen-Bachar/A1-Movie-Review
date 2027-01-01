import jwt from 'jsonwebtoken';
import request from 'supertest';
import { app } from '../../src/app';
import { Review } from '../../src/models/review.model';
import { bearerToken, createMovie, createReview, createUser } from '../helpers/builders';
import { clearTestDatabase, startTestDatabase, stopTestDatabase } from '../helpers/database';

const UNKNOWN_ID = '676c0b2f2b3c4d5e6f708092';
const validBody = { rating: 5, content: 'Thoughtful and beautifully shot.' };

const getReviews = (movieId: string, query = '') =>
  request(app).get(`/api/v1/movies/${movieId}/reviews${query}`);
const postReview = (movieId: string, body: object) =>
  request(app).post(`/api/v1/movies/${movieId}/reviews`).send(body);

function expectError(res: request.Response, status: number, code: string) {
  expect(res.status).toBe(status);
  expect(res.body).toMatchObject({ error: { code } });
}

beforeAll(startTestDatabase);
afterEach(clearTestDatabase);
afterAll(stopTestDatabase);

describe('POST /movies/:movieId/reviews', () => {
  it('returns 201 with the review, written by the logged-in user', async () => {
    const movie = await createMovie();
    const user = await createUser();

    const res = await postReview(movie.id, validBody).set('Authorization', bearerToken(user));

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      data: {
        id: expect.stringMatching(/^[0-9a-f]{24}$/) as string,
        movieId: movie.id,
        user: { id: user.id, username: user.username },
        ...validBody,
        createdAt: expect.any(String) as string,
        updatedAt: expect.any(String) as string,
      },
    });
  });

  it('returns 409 for a second review by the same user', async () => {
    const movie = await createMovie();
    const authorization = bearerToken(await createUser());
    await postReview(movie.id, validBody).set('Authorization', authorization);

    const res = await postReview(movie.id, validBody).set('Authorization', authorization);

    expectError(res, 409, 'REVIEW_EXISTS');
  });

  it('returns 404 for a movie that does not exist', async () => {
    const res = await postReview(UNKNOWN_ID, validBody).set(
      'Authorization',
      bearerToken(await createUser()),
    );

    expectError(res, 404, 'MOVIE_NOT_FOUND');
  });

  it('returns 400 for a malformed movie id', async () => {
    const res = await postReview('abc', validBody).set(
      'Authorization',
      bearerToken(await createUser()),
    );

    expectError(res, 400, 'VALIDATION_ERROR');
  });

  it("returns 400 when another user's id is sent, and saves nothing", async () => {
    const movie = await createMovie();
    const other = await createUser();

    const res = await postReview(movie.id, { ...validBody, user: other.id }).set(
      'Authorization',
      bearerToken(await createUser()),
    );

    expectError(res, 400, 'VALIDATION_ERROR');
    expect(await Review.countDocuments()).toBe(0);
  });

  it('checks the login first, then the body, then the movie', async () => {
    const invalidBody = { rating: 6 };

    expectError(await postReview(UNKNOWN_ID, invalidBody), 401, 'UNAUTHORIZED');
    expectError(
      await postReview(UNKNOWN_ID, invalidBody).set(
        'Authorization',
        bearerToken(await createUser()),
      ),
      400,
      'VALIDATION_ERROR',
    );
  });
});

describe('GET /movies/:movieId/reviews', () => {
  it('lets a guest read the reviews, without any email', async () => {
    const author = await createUser();
    const review = await createReview({ user: author._id });

    const res = await getReviews(review.movie.toString());

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      data: [
        {
          id: review.id,
          movieId: review.movie.toString(),
          user: { id: author.id, username: author.username },
          rating: review.rating,
          content: review.content,
          createdAt: review.createdAt.toISOString(),
          updatedAt: review.updatedAt.toISOString(),
        },
      ],
      meta: { page: 1, limit: 10, total: 1, totalPages: 1 },
    });
  });

  it('works with an expired token', async () => {
    const movie = await createMovie();
    const expired = jwt.sign({ role: 'user' }, process.env.JWT_SECRET!, {
      subject: UNKNOWN_ID,
      expiresIn: -1,
    });

    const res = await getReviews(movie.id).set('Authorization', `Bearer ${expired}`);

    expect(res.status).toBe(200);
  });

  it('uses page and limit', async () => {
    const movie = await createMovie();
    for (let i = 0; i < 3; i += 1) await createReview({ movie: movie._id });

    const res = await getReviews(movie.id, '?page=2&limit=2');
    const { data, meta } = res.body as { data: unknown[]; meta: object };

    expect(data).toHaveLength(1);
    expect(meta).toEqual({ page: 2, limit: 2, total: 3, totalPages: 2 });
  });

  it('returns 200 with an empty list for the highest possible page', async () => {
    const review = await createReview();

    const res = await getReviews(
      review.movie.toString(),
      `?page=${Number.MAX_SAFE_INTEGER}&limit=100`,
    );

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ data: [], meta: { total: 1, totalPages: 1 } });
  });

  it.each(['?page=0', '?limit=101', '?limit=ten', '?page=1&page=2', '?rating=5'])(
    'returns 400 for %s',
    async (query) => {
      const movie = await createMovie();

      expectError(await getReviews(movie.id, query), 400, 'VALIDATION_ERROR');
    },
  );

  it('returns 400 for a malformed movie id, and 404 for an unknown one', async () => {
    expectError(await getReviews('abc'), 400, 'VALIDATION_ERROR');
    expectError(await getReviews(UNKNOWN_ID), 404, 'MOVIE_NOT_FOUND');
  });
});

describe('Swagger for reviews', () => {
  it.each([
    ['/movies/{movieId}/reviews', 'get', ['200', '400', '404', '500'], false],
    ['/movies/{movieId}/reviews', 'post', ['201', '400', '401', '404', '409', '500'], true],
  ])('documents %s %s', async (path, method, statuses, isProtected) => {
    const res = await request(app).get('/api-docs.json');
    const { paths } = res.body as {
      paths: Record<string, Record<string, { responses: object; security?: object[] }>>;
    };
    const operation = paths[path]?.[method];

    expect(operation).toMatchObject({ tags: ['Reviews'], summary: expect.any(String) as string });
    expect(Object.keys(operation!.responses).sort()).toEqual(statuses);
    expect(operation!.security).toEqual(isProtected ? [{ bearerAuth: [] }] : undefined);
  });
});
