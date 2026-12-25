import { authenticate } from '../../src/middleware/authenticate';
import { signToken } from '../../src/utils/jwt';
import { mockRequest, mockResponse } from '../helpers/http';

const user = { id: '676c0a1f2b3c4d5e6f708091', role: 'admin' } as const;

function run(authorization?: string) {
  const req = mockRequest({ headers: { authorization } });
  const next = jest.fn();
  authenticate(req, mockResponse(), next);
  return { req, next };
}

describe('authenticate', () => {
  it.each(['Bearer', 'bearer'])('sets req.user for a valid token (%s)', (scheme) => {
    const { req, next } = run(`${scheme} ${signToken(user)}`);

    expect(req.user).toEqual(user);
    expect(next).toHaveBeenCalledWith();
  });

  it.each([
    ['no header', undefined],
    ['an empty header', ''],
    ['no token', 'Bearer'],
    ['another scheme', `Basic ${signToken(user)}`],
    ['a bare token', signToken(user)],
    ['an invalid token', 'Bearer not-a-token'],
  ])('gives 401 for %s', (_case, authorization) => {
    const { req, next } = run(authorization);

    expect(req.user).toBeUndefined();
    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ status: 401, code: 'UNAUTHORIZED' }),
    );
  });
});
