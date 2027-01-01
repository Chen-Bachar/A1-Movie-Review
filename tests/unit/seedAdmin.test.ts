import { mongo } from 'mongoose';
import { User } from '../../src/models/user.model';
import { seedAdmin } from '../../src/scripts/seedAdmin';
import { verifyPassword } from '../../src/utils/password';

const admin = { username: 'admin', email: 'admin@example.com', password: 'correct-horse' };

describe('seedAdmin', () => {
  it('creates an admin with a hash instead of the password', async () => {
    jest.spyOn(User, 'findOne').mockResolvedValue(null);
    const create = jest.spyOn(User, 'create').mockResolvedValue([] as never);

    expect(await seedAdmin(admin)).toBe('created');

    const saved = create.mock.calls[0]![0] as unknown as Record<string, string>;
    expect(Object.keys(saved).sort()).toEqual(['email', 'passwordHash', 'role', 'username']);
    expect(saved.role).toBe('admin');
    expect(await verifyPassword(admin.password, saved.passwordHash!)).toBe(true);
  });

  it('creates nobody when the admin already exists', async () => {
    jest.spyOn(User, 'findOne').mockResolvedValue(new User({ ...admin, role: 'admin' }));
    const create = jest.spyOn(User, 'create');

    expect(await seedAdmin(admin)).toBe('already exists');
    expect(create).not.toHaveBeenCalled();
  });

  it.each(['username', 'email'])('fails when another account has the %s', async (field) => {
    jest.spyOn(User, 'findOne').mockResolvedValue(null);
    jest
      .spyOn(User, 'create')
      .mockRejectedValue(new mongo.MongoServerError({ code: 11000, keyPattern: { [field]: 1 } }));

    await expect(seedAdmin(admin)).rejects.toThrow(`Another account already uses this ${field}`);
  });

  it('passes on any other error', async () => {
    const error = new Error('connection lost');
    jest.spyOn(User, 'findOne').mockResolvedValue(null);
    jest.spyOn(User, 'create').mockRejectedValue(error);

    await expect(seedAdmin(admin)).rejects.toBe(error);
  });
});
