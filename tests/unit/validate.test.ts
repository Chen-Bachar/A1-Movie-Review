import { z } from 'zod';
import { validate } from '../../src/middleware/validate';
import type { AppError } from '../../src/utils/AppError';
import { mockRequest, mockResponse } from '../helpers/http';

const bodySchema = z.strictObject({
  title: z.string().trim().min(1),
  rating: z.number().int().max(5),
});

describe('validate', () => {
  it('stores converted data in res.locals.validated and continues', () => {
    const query = { page: '2' };
    const req = mockRequest({ body: { title: ' Arrival ', rating: 5 }, query });
    const res = mockResponse();
    const next = jest.fn();

    validate({ body: bodySchema, query: z.strictObject({ page: z.coerce.number() }) })(
      req,
      res,
      next,
    );

    expect(res.locals.validated).toEqual({
      body: { title: 'Arrival', rating: 5 },
      query: { page: 2 },
    });
    expect(req.query).toBe(query);
    expect(next).toHaveBeenCalledWith();
  });

  function validationError(schemas: Parameters<typeof validate>[0], req = mockRequest()): AppError {
    const next = jest.fn();
    const res = mockResponse();
    validate(schemas)(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(res.locals.validated).toBeUndefined();
    const [error] = next.mock.calls[0] as [AppError];
    expect(error).toMatchObject({ status: 400, code: 'VALIDATION_ERROR' });
    return error;
  }

  const fieldsOf = (error: AppError) => error.details?.map((detail) => detail.field);

  it('reports every invalid field across the path, query and body', () => {
    const error = validationError(
      {
        params: z.strictObject({ movieId: z.string().length(24) }),
        query: z.strictObject({ page: z.coerce.number() }),
        body: bodySchema,
      },
      mockRequest({
        params: { movieId: 'x' },
        query: { page: 'y' },
        body: { title: '', rating: 9 },
      }),
    );

    expect(fieldsOf(error)).toEqual(['movieId', 'page', 'title', 'rating']);
  });

  it('names each unknown field', () => {
    const body = { title: 'Arrival', rating: 5, role: 'admin', createdBy: 'me' };

    expect(fieldsOf(validationError({ body: bodySchema }, mockRequest({ body })))).toEqual([
      'role',
      'createdBy',
    ]);
  });

  it('gives the full path of nested fields', () => {
    const error = validationError(
      { body: z.object({ cast: z.array(z.string()) }) },
      mockRequest({ body: { cast: ['Amy Adams', 7] } }),
    );

    expect(fieldsOf(error)).toEqual(['cast.1']);
  });

  it('reports a missing body', () => {
    expect(fieldsOf(validationError({ body: bodySchema }))).toEqual(['body']);
  });
});
