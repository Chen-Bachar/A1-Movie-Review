import { User } from '../../src/models/user.model';
import { authenticate } from '../../src/middleware/authenticate';
import { signToken } from '../../src/utils/jwt';
import { mockRequest, mockResponse } from '../helpers/http';

const user = { id: '676c0a1f2b3c4d5e6f708091', role: 'admin' } as const;

/** Replaces the database check for the token's user. */
function mockUserExists(exists: boolean) {
  return jest.spyOn(User, 'exists').mockResolvedValue((exists ? { _id: user.id } : null) as never);
}

async function run(authorization?: string) {
  const req = mockRequest({ headers: { authorization } });
  const next = jest.fn();
  await authenticate(req, mockResponse(), next);
  return { req, next };
}

describe('authenticate', () => {
  it.each(['Bearer', 'bearer'])('sets req.user for a valid token (%s)', async (scheme) => {
    const exists = mockUserExists(true);

    const { req, next } = await run(`${scheme} ${signToken(user)}`);

    expect(req.user).toEqual(user);
    expect(next).toHaveBeenCalledWith();
    expect(exists).toHaveBeenCalledWith({ _id: user.id });
  });

  it.each([
    ['no header', undefined],
    ['an empty header', ''],
    ['no token', 'Bearer'],
    ['another scheme', `Basic ${signToken(user)}`],
    ['a bare token', signToken(user)],
    ['an invalid token', 'Bearer not-a-token'],
  ])('gives 401 for %s', async (_case, authorization) => {
    const exists = mockUserExists(true);

    const { req, next } = await run(authorization);

    expect(exists).not.toHaveBeenCalled();

    expect(req.user).toBeUndefined();
    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ status: 401, code: 'UNAUTHORIZED' }),
    );
  });

  it('gives 401 when the user of a valid token no longer exists', async () => {
    mockUserExists(false);

    const { req, next } = await run(`Bearer ${signToken(user)}`);

    expect(req.user).toBeUndefined();
    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ status: 401, code: 'UNAUTHORIZED' }),
    );
  });
});
