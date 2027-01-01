import { User } from '../../src/models/user.model';
import { login, register } from '../../src/services/auth.service';
import { clearTestDatabase, startTestDatabase, stopTestDatabase } from '../helpers/database';

const dana = { username: 'dana', email: 'dana@example.com', password: 'correct-horse' };

describe('auth service', () => {
  beforeAll(startTestDatabase);
  afterEach(clearTestDatabase);
  afterAll(stopTestDatabase);

  it('registers a user who can then log in', async () => {
    const registered = await register(dana);

    expect((await login(dana)).user).toEqual(registered);
  });

  it('stores a hash and the role user', async () => {
    await register(dana);

    const saved = await User.findOne({ email: dana.email }).select('+passwordHash');
    expect(saved?.passwordHash).toMatch(/^\$2/);
    expect(saved?.role).toBe('user');
  });

  it.each([
    ['username', { username: 'DANA', email: 'other@example.com' }, 'USERNAME_TAKEN'],
    ['email', { username: 'other', email: 'Dana@Example.com' }, 'EMAIL_TAKEN'],
  ])('rejects the same %s in a different letter case', async (_field, changes, code) => {
    await register(dana);

    await expect(register({ ...dana, ...changes })).rejects.toMatchObject({ status: 409, code });
    expect(await User.countDocuments()).toBe(1);
  });

  it('creates one user when two identical registrations arrive together', async () => {
    const results = await Promise.allSettled([register(dana), register(dana)]);

    expect(results.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(await User.countDocuments()).toBe(1);
  });
});
