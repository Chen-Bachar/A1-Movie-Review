import { AppError } from '../../src/utils/AppError';

describe('AppError', () => {
  it('carries a status, code and message', () => {
    const error = new AppError(404, 'MOVIE_NOT_FOUND', 'Movie not found');

    expect(error).toBeInstanceOf(Error);
    expect(error).toMatchObject({
      name: 'AppError',
      status: 404,
      code: 'MOVIE_NOT_FOUND',
      message: 'Movie not found',
      details: undefined,
    });
  });

  it('can carry field details', () => {
    const details = [{ field: 'rating', message: 'Too high' }];

    expect(new AppError(400, 'VALIDATION_ERROR', 'Invalid', details).details).toEqual(details);
  });
});
