import { errorHandler } from '../../src/middleware/errorHandler';
import { AppError } from '../../src/utils/AppError';
import { mockRequest, mockResponse } from '../helpers/http';

function handle(error: unknown, headersSent = false) {
  const res = mockResponse(headersSent);
  const next = jest.fn();
  errorHandler(error, mockRequest(), res, next);
  return { res, next };
}

describe('errorHandler', () => {
  let log: jest.SpyInstance;

  beforeEach(() => {
    log = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  it('formats an AppError without details', () => {
    const { res } = handle(new AppError(404, 'MOVIE_NOT_FOUND', 'Movie not found'));

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json.mock.calls[0]).toStrictEqual([
      { error: { code: 'MOVIE_NOT_FOUND', message: 'Movie not found' } },
    ]);
    expect(log).not.toHaveBeenCalled();
  });

  it('includes details when the AppError has them', () => {
    const details = [{ field: 'rating', message: 'Too high' }];
    const { res } = handle(new AppError(400, 'VALIDATION_ERROR', 'Invalid', details));

    expect(res.json).toHaveBeenCalledWith({
      error: { code: 'VALIDATION_ERROR', message: 'Invalid', details },
    });
  });

  it.each([new Error('connection string leaked'), 'a thrown string', null])(
    'hides and logs an unexpected error (%s)',
    (error) => {
      const { res } = handle(error);

      expect(res.status).toHaveBeenCalledWith(500);
      expect(res.json).toHaveBeenCalledWith({
        error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' },
      });
      expect(log).toHaveBeenCalledWith(error);
    },
  );

  it('returns 400 for a URL that cannot be decoded', () => {
    const { res } = handle(new URIError("Failed to decode param '%ZZ'"));

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details: [{ field: 'path', message: 'URL is not correctly encoded' }],
      },
    });
    expect(log).not.toHaveBeenCalled();
  });

  it('leaves the response to Express when it has already started', () => {
    const error = new Error('too late');
    const { res, next } = handle(error, true);

    expect(next).toHaveBeenCalledWith(error);
    expect(res.json).not.toHaveBeenCalled();
  });
});
