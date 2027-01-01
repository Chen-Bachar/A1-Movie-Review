import { mongo, Types } from 'mongoose';
import { User } from '../../src/models/user.model';
import { getCurrentUser, login, register } from '../../src/services/auth.service';
import { verifyToken } from '../../src/utils/jwt';
import { hashPassword, verifyPassword } from '../../src/utils/password';

const input = { username: 'dana', email: 'dana@example.com', password: 'correct-horse' };

function buildUser(passwordHash = 'hash') {
  return new User({
    _id: new Types.ObjectId(),
    username: input.username,
    email: input.email,
    passwordHash,
    createdAt: new Date(),
  });
}

/** Replaces `User.findOne(...).select(...)`. */
function mockFindOne(user: ReturnType<typeof buildUser> | null) {
  const select = jest.fn().mockResolvedValue(user);
  jest.spyOn(User, 'findOne').mockReturnValue({ select } as never);
}

function duplicateKeyError(field: string) {
  return new mongo.MongoServerError({ code: 11000, keyPattern: { [field]: 1 } });
}

describe('register', () => {
  it('saves a hash instead of the password, and returns neither', async () => {
    const create = jest.spyOn(User, 'create').mockResolvedValue(buildUser() as never);

    const user = await register(input);

    const saved = create.mock.calls[0]![0] as unknown as Record<string, string>;
    expect(Object.keys(saved).sort()).toEqual(['email', 'passwordHash', 'username']);
    expect(await verifyPassword(input.password, saved.passwordHash!)).toBe(true);
    expect(Object.keys(user).sort()).toEqual(['createdAt', 'email', 'id', 'role', 'username']);
    expect(user.role).toBe('user');
  });

  it.each([
    ['username', 'USERNAME_TAKEN'],
    ['email', 'EMAIL_TAKEN'],
  ])('turns a duplicate %s into 409 %s', async (field, code) => {
    jest.spyOn(User, 'create').mockRejectedValue(duplicateKeyError(field));

    await expect(register(input)).rejects.toMatchObject({ status: 409, code });
  });

  it('passes on any other error', async () => {
    const error = new Error('connection lost');
    jest.spyOn(User, 'create').mockRejectedValue(error);

    await expect(register(input)).rejects.toBe(error);
  });
});

describe('login', () => {
  it('returns the user and a token for that user', async () => {
    const user = buildUser(await hashPassword(input.password));
    mockFindOne(user);

    const result = await login(input);

    expect(verifyToken(result.token)).toEqual({ id: user.id, role: 'user' });
    expect(result.user).toMatchObject({ id: user.id, username: 'dana' });
    expect(result.user).not.toHaveProperty('passwordHash');
  });

  it('gives the same error for an unknown email and a wrong password', async () => {
    mockFindOne(null);
    const unknownEmail: unknown = await login(input).catch((error: unknown) => error);
    mockFindOne(buildUser(await hashPassword('another-password')));
    const wrongPassword: unknown = await login(input).catch((error: unknown) => error);

    expect(unknownEmail).toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS' });
    expect(wrongPassword).toEqual(unknownEmail);
  });
});

describe('getCurrentUser', () => {
  it('returns the user', async () => {
    const user = buildUser();
    jest.spyOn(User, 'findById').mockResolvedValue(user);

    expect(await getCurrentUser(user.id)).toMatchObject({ email: input.email });
  });

  it('gives 401 when the user no longer exists', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(null);

    await expect(getCurrentUser('676c0a1f2b3c4d5e6f708091')).rejects.toMatchObject({
      status: 401,
      code: 'UNAUTHORIZED',
    });
  });
});
