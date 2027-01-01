import request from 'supertest';
import { app } from '../../src/app';
import { clearTestDatabase, startTestDatabase, stopTestDatabase } from '../helpers/database';

// Flows that cross accounts, movies and reviews, using only HTTP requests.

const movieBody = {
  title: 'Arrival',
  releaseYear: 2016,
  genre: ['Sci-Fi'],
  director: 'Denis Villeneuve',
};

interface Session {
  userId: string;
  authorization: string;
}

async function signUp(username: string): Promise<Session> {
  const credentials = { email: `${username}@example.com`, password: 'correct-horse' };
  await request(app)
    .post('/api/v1/auth/register')
    .send({ username, ...credentials })
    .expect(201);

  const res = await request(app).post('/api/v1/auth/login').send(credentials).expect(200);
  const { token, user } = (res.body as { data: { token: string; user: { id: string } } }).data;
  return { userId: user.id, authorization: `Bearer ${token}` };
}

async function addMovie({ authorization }: Session): Promise<string> {
  const res = await request(app)
    .post('/api/v1/movies')
    .set('Authorization', authorization)
    .send(movieBody)
    .expect(201);
  return (res.body as { data: { id: string } }).data.id;
}

async function addReview({ authorization }: Session, movieId: string): Promise<void> {
  await request(app)
    .post(`/api/v1/movies/${movieId}/reviews`)
    .set('Authorization', authorization)
    .send({ rating: 5, content: 'Thoughtful and beautifully shot.' })
    .expect(201);
}

beforeAll(startTestDatabase);
afterEach(clearTestDatabase);
afterAll(stopTestDatabase);

describe('A-14: a deleted movie', () => {
  it('returns 404 for its review list', async () => {
    const creator = await signUp('dana');
    const movieId = await addMovie(creator);
    await addReview(await signUp('noam'), movieId);
    const getReviews = () => request(app).get(`/api/v1/movies/${movieId}/reviews`);
    expect((await getReviews()).body).toMatchObject({ meta: { total: 1 } });

    await request(app)
      .delete(`/api/v1/movies/${movieId}`)
      .set('Authorization', creator.authorization)
      .expect(204);

    const res = await getReviews();
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ error: { code: 'MOVIE_NOT_FOUND' } });
  });
});

describe('A-19: /api-docs.json', () => {
  it('is served and contains all 13 endpoints', async () => {
    const res = await request(app).get('/api-docs.json').expect(200);
    const { paths } = res.body as { paths: Record<string, object> };

    const endpoints = Object.entries(paths).flatMap(([path, operations]) =>
      Object.keys(operations).map((method) => `${method.toUpperCase()} ${path}`),
    );

    expect(endpoints.sort()).toEqual(
      [
        'POST /auth/register',
        'POST /auth/login',
        'GET /auth/me',
        'PATCH /auth/me',
        'GET /movies',
        'POST /movies',
        'GET /movies/{movieId}',
        'PATCH /movies/{movieId}',
        'DELETE /movies/{movieId}',
        'GET /movies/{movieId}/reviews',
        'POST /movies/{movieId}/reviews',
        'PATCH /reviews/{reviewId}',
        'DELETE /reviews/{reviewId}',
      ].sort(),
    );
  });
});

describe('A-30: after a username change', () => {
  it('shows the new username on existing movies and reviews', async () => {
    const dana = await signUp('dana');
    const movieId = await addMovie(dana);
    await addReview(dana, movieId);

    await request(app)
      .patch('/api/v1/auth/me')
      .set('Authorization', dana.authorization)
      .send({ username: 'dana_k' })
      .expect(200);

    const renamed = { id: dana.userId, username: 'dana_k' };
    const movie = await request(app).get(`/api/v1/movies/${movieId}`).expect(200);
    const movies = await request(app).get('/api/v1/movies').expect(200);
    const reviews = await request(app).get(`/api/v1/movies/${movieId}/reviews`).expect(200);
    expect(movie.body).toMatchObject({ data: { createdBy: renamed } });
    expect(movies.body).toMatchObject({ data: [{ createdBy: renamed }] });
    expect(reviews.body).toMatchObject({ data: [{ user: renamed }] });
  });
});
