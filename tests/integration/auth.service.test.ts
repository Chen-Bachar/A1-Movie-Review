import { User } from '../../src/models/user.model';
import { login, register, updateCurrentUser } from '../../src/services/auth.service';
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

  describe('updateCurrentUser', () => {
    const noa = { username: 'noa', email: 'noa@example.com', password: 'another-horse' };

    const findAll = () => User.find().select('+passwordHash').sort('_id').lean();

    it.each([
      ['username', { username: 'dana_k' }],
      ['email', { email: 'new@example.com' }],
    ])('changes only the %s, and leaves other users alone', async (_field, changes) => {
      const { id } = await register(dana);
      await register(noa);
      const [danaBefore, noaBefore] = await findAll();

      await updateCurrentUser(id, changes);

      const [danaAfter, noaAfter] = await findAll();
      expect(danaAfter).toEqual({
        ...danaBefore,
        ...changes,
        updatedAt: expect.any(Date) as Date,
      });
      expect(noaAfter).toEqual(noaBefore);
    });

    it('changes only the password hash when the password is sent', async () => {
      const { id } = await register(dana);
      const [before] = await findAll();

      await updateCurrentUser(id, { password: 'new-horse', currentPassword: dana.password });

      const [after] = await findAll();
      expect(after).toMatchObject({ username: dana.username, email: dana.email, role: 'user' });
      expect(after?.passwordHash).not.toBe(before?.passwordHash);
    });

    it.each([
      ['username', { username: 'NOA', email: 'new@example.com' }, 'USERNAME_TAKEN'],
      ['email', { username: 'dana_k', email: 'Noa@Example.com' }, 'EMAIL_TAKEN'],
    ])("rejects another user's %s and saves nothing", async (_field, changes, code) => {
      const { id } = await register(dana);
      await register(noa);
      const before = await findAll();

      await expect(updateCurrentUser(id, changes)).rejects.toMatchObject({ status: 409, code });
      expect(await findAll()).toEqual(before);
    });

    it.each([
      ['your own current values', { username: 'dana', email: 'dana@example.com' }],
      ['your own username in another letter case', { username: 'DANA' }],
    ])('accepts %s', async (_case, changes) => {
      const { id } = await register(dana);

      expect(await updateCurrentUser(id, changes)).toMatchObject(changes);
    });
  });
});
