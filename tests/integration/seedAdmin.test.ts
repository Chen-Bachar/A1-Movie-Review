import { User } from '../../src/models/user.model';
import { seedAdmin } from '../../src/scripts/seedAdmin';
import { login } from '../../src/services/auth.service';
import { createUser } from '../helpers/builders';
import { clearTestDatabase, startTestDatabase, stopTestDatabase } from '../helpers/database';

const admin = { username: 'admin', email: 'admin@example.com', password: 'correct-horse' };

const findAll = () => User.find().select('+passwordHash').lean();

describe('seedAdmin', () => {
  beforeAll(startTestDatabase);
  afterEach(clearTestDatabase);
  afterAll(stopTestDatabase);

  it('creates an admin who can log in', async () => {
    expect(await seedAdmin(admin)).toBe('created');

    expect((await login(admin)).user).toMatchObject({ username: 'admin', role: 'admin' });
  });

  it('changes nothing when it runs again, even with a new username and password', async () => {
    await seedAdmin(admin);
    const before = await findAll();

    expect(await seedAdmin({ ...admin, username: 'boss', password: 'another-horse' })).toBe(
      'already exists',
    );
    expect(await findAll()).toEqual(before);
  });

  it.each([
    ['email', { email: admin.email }],
    ['username', { username: 'ADMIN' }],
  ])('never promotes an existing user with the same %s', async (_field, existing) => {
    await createUser(existing);
    const before = await findAll();

    await expect(seedAdmin(admin)).rejects.toThrow('Another account already uses this');
    expect(await findAll()).toEqual(before);
  });

  it('fails when the username belongs to an admin with a different email', async () => {
    await createUser({ username: admin.username, role: 'admin' });

    await expect(seedAdmin(admin)).rejects.toThrow('Another account already uses this username');
    expect(await User.countDocuments()).toBe(1);
  });
});
