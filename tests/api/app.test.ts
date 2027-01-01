import request from 'supertest';
import { app } from '../../src/app';

interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

describe('app', () => {
  it('returns 404 ROUTE_NOT_FOUND for an unknown route', async () => {
    const res = await request(app).get('/api/v1/unknown');

    expect(res.status).toBe(404);
    expect((res.body as ErrorBody).error.code).toBe('ROUTE_NOT_FOUND');
  });

  it('returns 400 INVALID_BODY for malformed JSON', async () => {
    const res = await request(app)
      .post('/api/v1/movies')
      .set('Content-Type', 'application/json')
      .send('{"title":');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: { code: 'INVALID_BODY', message: 'Request body must be valid JSON of at most 100 KB' },
    });
  });

  it('returns 400 INVALID_BODY for a body over 100 KB', async () => {
    const res = await request(app)
      .post('/api/v1/movies')
      .send({ title: 'a'.repeat(101 * 1024) });

    expect(res.status).toBe(400);
    expect((res.body as ErrorBody).error.code).toBe('INVALID_BODY');
  });

  it('does not reveal the framework', async () => {
    const res = await request(app).get('/api/v1/unknown');

    expect(res.headers).not.toHaveProperty('x-powered-by');
  });
});

describe('Swagger', () => {
  it('serves the interactive page', async () => {
    const res = await request(app).get('/api-docs/');

    expect(res.status).toBe(200);
    expect(res.text).toContain('swagger-ui');
  });

  it('serves the OpenAPI document with the shared parts', async () => {
    const res = await request(app).get('/api-docs.json');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      openapi: '3.0.3',
      servers: [{ url: '/api/v1' }],
      components: {
        securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
        schemas: { Error: {}, PaginationMeta: {} },
      },
    });
  });

  it('has a schema for every request and response', async () => {
    const res = await request(app).get('/api-docs.json');
    const { components } = res.body as {
      components: Record<'schemas' | 'responses' | 'parameters', object>;
    };

    expect(Object.keys(components.schemas).sort()).toEqual([
      'CreateMovieRequest',
      'CreateReviewRequest',
      'Error',
      'LoginRequest',
      'Movie',
      'PaginationMeta',
      'RegisterRequest',
      'Review',
      'UpdateAccountRequest',
      'UpdateMovieRequest',
      'UpdateReviewRequest',
      'User',
      'UserSummary',
    ]);
    expect(Object.keys(components.responses).sort()).toEqual([
      'BadRequest',
      'Conflict',
      'Forbidden',
      'InternalError',
      'NotFound',
      'Unauthorized',
    ]);
    expect(Object.keys(components.parameters).sort()).toEqual([
      'Limit',
      'MovieId',
      'Page',
      'ReviewId',
    ]);
  });

  it('only refers to parts that exist', async () => {
    const res = await request(app).get('/api-docs.json');
    const refs = [...res.text.matchAll(/"\$ref":"#\/([^"]+)"/g)].map((match) => match[1]!);

    expect(refs.length).toBeGreaterThan(0);
    for (const ref of refs) {
      expect(res.body).toHaveProperty(ref.split('/'));
    }
  });
});
