import jwt from 'jsonwebtoken';
import request from 'supertest';
import { app } from '../../src/app';
import { getEnv } from '../../src/config/env';
import { Movie } from '../../src/models/movie.model';
import { Review } from '../../src/models/review.model';
import { bearerToken, createMovie, createReview, createUser } from '../helpers/builders';
import { clearTestDatabase, startTestDatabase, stopTestDatabase } from '../helpers/database';

beforeAll(startTestDatabase);
afterEach(clearTestDatabase);
afterAll(stopTestDatabase);

const UNKNOWN_ID = '676c0b2f2b3c4d5e6f708092';

const arrival = {
  title: 'Arrival',
  releaseYear: 2016,
  genre: ['Drama', 'Sci-Fi'],
  director: 'Denis Villeneuve',
  cast: ['Amy Adams', 'Jeremy Renner'],
  description: 'A linguist works to communicate with alien visitors.',
};

function expectError(res: request.Response, status: number, code: string) {
  expect(res.status).toBe(status);
  expect(res.body).toMatchObject({ error: { code } });
}

describe('POST /api/v1/movies', () => {
  it('returns 201 with the logged-in user as the creator', async () => {
    const user = await createUser();

    const res = await request(app)
      .post('/api/v1/movies')
      .set('Authorization', bearerToken(user))
      .send(arrival);

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      data: {
        ...arrival,
        id: expect.stringMatching(/^[0-9a-f]{24}$/) as string,
        createdBy: { id: user.id, username: user.username },
        averageRating: null,
        reviewCount: 0,
        createdAt: expect.any(String) as string,
        updatedAt: expect.any(String) as string,
      },
    });
  });

  it('returns 400 when the body sends createdBy', async () => {
    const user = await createUser();

    const res = await request(app)
      .post('/api/v1/movies')
      .set('Authorization', bearerToken(user))
      .send({ ...arrival, createdBy: user.id });

    expectError(res, 400, 'VALIDATION_ERROR');
    expect(res.body).toMatchObject({
      error: { details: [{ field: 'createdBy', message: 'Unknown field' }] },
    });
    expect(await Movie.countDocuments()).toBe(0);
  });

  it('returns 409 for a duplicate movie', async () => {
    const user = await createUser();
    await createMovie({ title: 'Arrival', releaseYear: 2016, director: 'Denis Villeneuve' });

    const res = await request(app)
      .post('/api/v1/movies')
      .set('Authorization', bearerToken(user))
      .send({ ...arrival, title: 'ARRIVAL' });

    expectError(res, 409, 'MOVIE_EXISTS');
  });

  it('returns 401 without a token, even when the body is invalid too', async () => {
    expectError(await request(app).post('/api/v1/movies').send(arrival), 401, 'UNAUTHORIZED');
    expectError(await request(app).post('/api/v1/movies').send({}), 401, 'UNAUTHORIZED');
  });
});

describe('GET /api/v1/movies', () => {
  it('shows a guest a page of movies with the total of all matches, and never an email', async () => {
    for (let index = 0; index < 3; index += 1) await createMovie({ genre: ['War'] });
    await createMovie({ genre: ['Comedy'] });

    const res = await request(app).get('/api/v1/movies?genre=War&limit=2');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ meta: { page: 1, limit: 2, total: 3, totalPages: 2 } });
    expect((res.body as { data: unknown[] }).data).toHaveLength(2);
    expect(res.text).not.toMatch(/email|@example\.com|passwordHash|_id|__v/);
  });

  it('returns an empty list with zero totals when nothing matches', async () => {
    const res = await request(app).get('/api/v1/movies?title=nothing');

    expect(res.body).toEqual({ data: [], meta: { page: 1, limit: 10, total: 0, totalPages: 0 } });
  });

  it('ignores an invalid token', async () => {
    const res = await request(app).get('/api/v1/movies').set('Authorization', 'Bearer nonsense');

    expect(res.status).toBe(200);
  });

  it.each(['limit=101', 'genre=Drama&genre=War', 'yearFrom=2020&yearTo=2010', 'unknown=1'])(
    'returns 400 for ?%s',
    async (query) => {
      expectError(await request(app).get(`/api/v1/movies?${query}`), 400, 'VALIDATION_ERROR');
    },
  );
});

describe('GET /api/v1/movies/:movieId', () => {
  it('shows a guest the movie with its ratings, and never an email', async () => {
    const movie = await createMovie();
    await createReview({ movie: movie._id, rating: 5 });
    await createReview({ movie: movie._id, rating: 4 });

    const res = await request(app).get(`/api/v1/movies/${movie.id}`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      data: { id: movie.id, title: movie.title, averageRating: 4.5, reviewCount: 2 },
    });
    expect(res.text).not.toMatch(/email|@example\.com|passwordHash|_id|__v/);
  });

  it('works with an expired token', async () => {
    const movie = await createMovie();
    const expired = jwt.sign({ role: 'user' }, getEnv().JWT_SECRET, {
      subject: UNKNOWN_ID,
      expiresIn: -1,
    });

    const res = await request(app)
      .get(`/api/v1/movies/${movie.id}`)
      .set('Authorization', `Bearer ${expired}`);

    expect(res.status).toBe(200);
  });

  it('returns 400 for a malformed id and 404 for an unknown one', async () => {
    expectError(await request(app).get('/api/v1/movies/123'), 400, 'VALIDATION_ERROR');
    expectError(await request(app).get(`/api/v1/movies/${UNKNOWN_ID}`), 404, 'MOVIE_NOT_FOUND');
  });
});

describe('PATCH /api/v1/movies/:movieId', () => {
  it('lets the creator and an admin update', async () => {
    const creator = await createUser();
    const admin = await createUser({ role: 'admin' });
    const movie = await createMovie({ createdBy: creator._id });

    for (const [user, title] of [
      [creator, 'By the creator'],
      [admin, 'By an admin'],
    ] as const) {
      const res = await request(app)
        .patch(`/api/v1/movies/${movie.id}`)
        .set('Authorization', bearerToken(user))
        .send({ title });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        data: { title, director: movie.director, createdBy: { id: creator.id } },
      });
    }
  });

  it('returns 403 to another user and changes nothing', async () => {
    const movie = await createMovie();

    const res = await request(app)
      .patch(`/api/v1/movies/${movie.id}`)
      .set('Authorization', bearerToken(await createUser()))
      .send({ title: 'Not mine' });

    expectError(res, 403, 'FORBIDDEN');
    expect((await Movie.findById(movie._id))?.title).toBe(movie.title);
  });

  it('returns 401 without a token', async () => {
    const movie = await createMovie();

    const res = await request(app).patch(`/api/v1/movies/${movie.id}`).send({});

    expectError(res, 401, 'UNAUTHORIZED');
  });

  it('checks the body before the permission', async () => {
    const movie = await createMovie();

    const res = await request(app)
      .patch(`/api/v1/movies/${movie.id}`)
      .set('Authorization', bearerToken(await createUser()))
      .send({});

    expectError(res, 400, 'VALIDATION_ERROR');
  });

  it('returns 400 for a malformed id and 404 for an unknown one', async () => {
    const token = bearerToken(await createUser());
    const update = (id: string) =>
      request(app).patch(`/api/v1/movies/${id}`).set('Authorization', token).send({ title: 'X' });

    expectError(await update('123'), 400, 'VALIDATION_ERROR');
    expectError(await update(UNKNOWN_ID), 404, 'MOVIE_NOT_FOUND');
  });

  it('returns 409 when the change duplicates another movie', async () => {
    const user = await createUser();
    const movie = await createMovie({ createdBy: user._id });
    const other = await createMovie();

    const res = await request(app)
      .patch(`/api/v1/movies/${movie.id}`)
      .set('Authorization', bearerToken(user))
      .send({ title: other.title });

    expectError(res, 409, 'MOVIE_EXISTS');
  });
});

describe('DELETE /api/v1/movies/:movieId', () => {
  async function remove(movieId: string, user?: Parameters<typeof bearerToken>[0]) {
    const req = request(app).delete(`/api/v1/movies/${movieId}`);
    return user ? req.set('Authorization', bearerToken(user)) : req;
  }

  it('returns 204 to the creator, and the movie is gone', async () => {
    const creator = await createUser();
    const movie = await createMovie({ createdBy: creator._id });
    await createReview({ movie: movie._id });

    const res = await remove(movie.id, creator);

    expect(res.status).toBe(204);
    expect(res.text).toBe('');
    expectError(await request(app).get(`/api/v1/movies/${movie.id}`), 404, 'MOVIE_NOT_FOUND');
    expect(await Review.countDocuments()).toBe(0);
  });

  it('returns 204 to an admin', async () => {
    const movie = await createMovie();

    const res = await remove(movie.id, await createUser({ role: 'admin' }));

    expect(res.status).toBe(204);
  });

  it('returns 403 to another user and deletes nothing', async () => {
    const movie = await createMovie();
    await createReview({ movie: movie._id });

    expectError(await remove(movie.id, await createUser()), 403, 'FORBIDDEN');
    expect(await Movie.countDocuments()).toBe(1);
    expect(await Review.countDocuments()).toBe(1);
  });

  it('returns 401 without a token', async () => {
    const movie = await createMovie();

    expectError(await remove(movie.id), 401, 'UNAUTHORIZED');
  });

  it('returns 400 for a malformed id and 404 for an unknown one', async () => {
    const user = await createUser();

    expectError(await remove('123', user), 400, 'VALIDATION_ERROR');
    expectError(await remove(UNKNOWN_ID, user), 404, 'MOVIE_NOT_FOUND');
  });

  it('returns 500 with no internal details when the deletion fails', async () => {
    const creator = await createUser();
    const movie = await createMovie({ createdBy: creator._id });
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.spyOn(Movie, 'findByIdAndDelete').mockRejectedValueOnce(new Error('secret detail'));

    const res = await remove(movie.id, creator);

    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' },
    });
  });

  it('gives one 204 and one 404 to two deletions sent together', async () => {
    const creator = await createUser();
    const movie = await createMovie({ createdBy: creator._id });

    const results = await Promise.all([remove(movie.id, creator), remove(movie.id, creator)]);

    expect(results.map((res) => res.status).sort()).toEqual([204, 404]);
  });
});

describe('Swagger', () => {
  it.each([
    ['/movies', 'get', ['200', '400', '500']],
    ['/movies', 'post', ['201', '400', '401', '409', '500']],
    ['/movies/{movieId}', 'get', ['200', '400', '404', '500']],
    ['/movies/{movieId}', 'patch', ['200', '400', '401', '403', '404', '409', '500']],
    ['/movies/{movieId}', 'delete', ['204', '400', '401', '403', '404', '500']],
  ])('documents every status of %s %s', async (path, method, statuses) => {
    const res = await request(app).get('/api-docs.json');
    const { paths } = res.body as {
      paths: Record<string, Record<string, { responses: object; security?: unknown }>>;
    };
    const operation = paths[path]?.[method];

    expect(Object.keys(operation?.responses ?? {})).toEqual(statuses);
    expect(operation?.security).toEqual(method === 'get' ? undefined : [{ bearerAuth: [] }]);
  });
});
