import { app } from '../../src/app';
import { authRouter } from '../../src/routes/auth.routes';
import { movieRouter } from '../../src/routes/movie.routes';
import { reviewRouter } from '../../src/routes/review.routes';

describe('route files', () => {
  it.each([
    ['auth', authRouter],
    ['movie', movieRouter],
    ['review', reviewRouter],
  ])('connects the %s routes to the app', (_name, router) => {
    expect(app.router.stack.map((layer) => layer.handle)).toContain(router);
  });
});
