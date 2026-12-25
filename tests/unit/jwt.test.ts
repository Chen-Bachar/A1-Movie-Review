import jwt from 'jsonwebtoken';
import { signToken, verifyToken } from '../../src/utils/jwt';

const secret = process.env.JWT_SECRET!;
const user = { id: '676c0a1f2b3c4d5e6f708091', role: 'user' } as const;
const unauthorized = expect.objectContaining({ status: 401, code: 'UNAUTHORIZED' }) as Error;

describe('tokens', () => {
  it('returns the user it was signed for', () => {
    expect(verifyToken(signToken(user))).toEqual(user);
  });

  it('holds only the id, role and dates, and lasts one hour', () => {
    const payload = jwt.decode(signToken(user)) as jwt.JwtPayload;

    expect(Object.keys(payload).sort()).toEqual(['exp', 'iat', 'role', 'sub']);
    expect(payload.exp! - payload.iat!).toBe(3600);
  });

  it('rejects an expired token', () => {
    const token = jwt.sign({ role: 'user' }, secret, { subject: user.id, expiresIn: -1 });

    expect(() => verifyToken(token)).toThrow(unauthorized);
  });

  it('rejects a token whose payload was changed', () => {
    const [header, , signature] = signToken(user).split('.');
    const payload = Buffer.from(JSON.stringify({ sub: user.id, role: 'admin' })).toString(
      'base64url',
    );

    expect(() => verifyToken(`${header}.${payload}.${signature}`)).toThrow(unauthorized);
  });

  it.each([
    ['another secret', jwt.sign({ role: 'user' }, 'x'.repeat(32), { subject: user.id })],
    [
      'another algorithm',
      jwt.sign({ role: 'user' }, secret, { subject: user.id, algorithm: 'HS512' }),
    ],
    ['no signature', jwt.sign({ role: 'user' }, '', { subject: user.id, algorithm: 'none' })],
    ['an unknown role', jwt.sign({ role: 'owner' }, secret, { subject: user.id })],
    ['no user id', jwt.sign({ role: 'user' }, secret)],
    ['a malformed user id', jwt.sign({ role: 'user' }, secret, { subject: 'abc' })],
    ['random text', 'not-a-token'],
  ])('rejects a token with %s', (_case, token) => {
    expect(() => verifyToken(token)).toThrow(unauthorized);
  });
});
