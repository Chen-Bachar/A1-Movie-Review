import { loginSchema, registerSchema } from '../../src/validators/auth.validator';

const validUser = { username: 'dana', email: 'dana@example.com', password: 'correct-horse' };

describe('registerSchema', () => {
  it('accepts a valid user', () => {
    expect(registerSchema.parse(validUser)).toEqual(validUser);
  });

  it('trims the username and email, and stores the email in lowercase', () => {
    const result = registerSchema.parse({
      ...validUser,
      username: ' Dana_1 ',
      email: ' Dana@Example.COM ',
    });

    expect(result).toMatchObject({ username: 'Dana_1', email: 'dana@example.com' });
  });

  it('keeps the password exactly as sent', () => {
    const password = '  Spaces kept  ';

    expect(registerSchema.parse({ ...validUser, password }).password).toBe(password);
  });

  it.each(['username', 'email', 'password'])('rejects a missing %s', (field) => {
    expect(registerSchema.safeParse({ ...validUser, [field]: undefined }).success).toBe(false);
  });

  it.each([
    ['username', 'a'.repeat(3)],
    ['username', 'a'.repeat(30)],
    ['email', `${'a'.repeat(64)}@${'b.'.repeat(93)}com`],
    ['password', 'a'.repeat(8)],
    ['password', 'a'.repeat(72)],
  ])('accepts a %s at the limit: %s', (field, value) => {
    expect(registerSchema.safeParse({ ...validUser, [field]: value }).success).toBe(true);
  });

  it.each([
    ['username', 'too short', 'ab'],
    ['username', 'too short after trimming', ' ab '],
    ['username', 'too long', 'a'.repeat(31)],
    ['username', 'with a space', 'dana k'],
    ['username', 'with a symbol', 'dana!'],
    ['username', 'that is not text', 12345],
    ['email', 'without a domain', 'dana'],
    ['email', 'that is empty', ''],
    ['email', 'over 254 characters', `${'a'.repeat(64)}@${'b.'.repeat(94)}com`],
    ['password', 'too short', 'a'.repeat(7)],
    ['password', 'over 72 bytes', 'a'.repeat(73)],
    // 37 characters, but 74 bytes in UTF-8.
    ['password', 'over 72 bytes in another alphabet', 'א'.repeat(37)],
  ])('rejects a %s %s', (field, _case, value) => {
    const result = registerSchema.safeParse({ ...validUser, [field]: value });

    expect(result.error?.issues.map((issue) => issue.path[0])).toEqual([field]);
  });

  it.each(['role', 'id'])('rejects the unknown field %s', (field) => {
    expect(registerSchema.safeParse({ ...validUser, [field]: 'admin' }).success).toBe(false);
  });
});

describe('loginSchema', () => {
  const credentials = { email: 'dana@example.com', password: 'x' };

  it('accepts any password that is not empty', () => {
    expect(loginSchema.parse(credentials)).toEqual(credentials);
  });

  it('converts the email the same way as registration', () => {
    const result = loginSchema.parse({ ...credentials, email: ' Dana@Example.COM ' });

    expect(result.email).toBe('dana@example.com');
  });

  it.each([
    ['a missing email', { password: 'x' }],
    ['a malformed email', { ...credentials, email: 'dana' }],
    ['a missing password', { email: 'dana@example.com' }],
    ['an empty password', { ...credentials, password: '' }],
    ['an unknown field', { ...credentials, username: 'dana' }],
  ])('rejects %s', (_case, body) => {
    expect(loginSchema.safeParse(body).success).toBe(false);
  });
});
