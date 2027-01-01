import { hashPassword, verifyPassword } from '../../src/utils/password';

describe('password hashing', () => {
  it('does not return the password itself', async () => {
    const hash = await hashPassword('correct-horse');

    expect(hash).not.toContain('correct-horse');
  });

  it('gives a different hash each time, because of the random salt', async () => {
    expect(await hashPassword('correct-horse')).not.toBe(await hashPassword('correct-horse'));
  });

  it('uses a bcrypt cost of 10', async () => {
    expect(await hashPassword('correct-horse')).toMatch(/^\$2[aby]\$10\$/);
  });

  it('accepts only the right password', async () => {
    const hash = await hashPassword('correct-horse');

    expect(await verifyPassword('correct-horse', hash)).toBe(true);
    expect(await verifyPassword('Correct-horse', hash)).toBe(false);
  });
});
