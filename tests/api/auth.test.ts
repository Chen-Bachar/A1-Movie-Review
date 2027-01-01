import jwt from 'jsonwebtoken';
import request from 'supertest';
import { app } from '../../src/app';
import { User } from '../../src/models/user.model';
import { bearerToken, createUser } from '../helpers/builders';
import { clearTestDatabase, startTestDatabase, stopTestDatabase } from '../helpers/database';

const dana = { username: 'dana', email: 'dana@example.com', password: 'correct-horse' };
const credentials = { email: dana.email, password: dana.password };

const register = (body: object) => request(app).post('/api/v1/auth/register').send(body);
const login = (body: object) => request(app).post('/api/v1/auth/login').send(body);
const getMe = () => request(app).get('/api/v1/auth/me');
const patchMe = (body: object) => request(app).patch('/api/v1/auth/me').send(body);

function expiredToken(): string {
  return jwt.sign({ role: 'user' }, process.env.JWT_SECRET!, {
    subject: '676c0a1f2b3c4d5e6f708091',
    expiresIn: -1,
  });
}

beforeAll(startTestDatabase);
afterEach(clearTestDatabase);
afterAll(stopTestDatabase);

describe('POST /auth/register', () => {
  it('returns 201 with the user, and no password or hash', async () => {
    const res = await register(dana);

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      data: {
        id: expect.stringMatching(/^[0-9a-f]{24}$/) as string,
        username: 'dana',
        email: 'dana@example.com',
        role: 'user',
        createdAt: expect.any(String) as string,
      },
    });
  });

  it('returns 400 when role is sent, and creates nobody', async () => {
    const res = await register({ ...dana, role: 'admin' });

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({
      error: { code: 'VALIDATION_ERROR', details: [{ field: 'role', message: 'Unknown field' }] },
    });
    expect(await User.countDocuments()).toBe(0);
  });

  it('returns 400 when there is no body', async () => {
    const res = await request(app).post('/api/v1/auth/register');

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
  });

  it.each([
    ['username', { ...dana, email: 'other@example.com' }, 'USERNAME_TAKEN'],
    ['email', { ...dana, username: 'other' }, 'EMAIL_TAKEN'],
  ])('returns 409 for a taken %s', async (_field, body, code) => {
    await register(dana);

    const res = await register(body);

    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: { code } });
  });
});

describe('POST /auth/login', () => {
  it('returns 200 with the user and a token that works', async () => {
    const registered = await register(dana);

    const res = await login(credentials);
    const { data } = res.body as { data: { token: string; user: object } };

    expect(res.status).toBe(200);
    expect(Object.keys(data).sort()).toEqual(['token', 'user']);
    expect({ data: data.user }).toEqual(registered.body);

    const me = await getMe().set('Authorization', `Bearer ${data.token}`);
    expect(me.status).toBe(200);
  });

  it('returns identical 401 responses for an unknown email and a wrong password', async () => {
    await register(dana);

    const unknownEmail = await login({ ...credentials, email: 'nobody@example.com' });
    const wrongPassword = await login({ ...credentials, password: 'wrong-password' });

    expect(unknownEmail.status).toBe(401);
    expect(unknownEmail.body).toMatchObject({ error: { code: 'INVALID_CREDENTIALS' } });
    expect(wrongPassword.status).toBe(401);
    expect(wrongPassword.body).toEqual(unknownEmail.body);
  });

  it('returns 400 for an invalid body', async () => {
    const res = await login({ email: dana.email });

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
  });
});

describe('public auth endpoints', () => {
  it('ignore an expired token', async () => {
    const authorization = `Bearer ${expiredToken()}`;

    expect((await register(dana).set('Authorization', authorization)).status).toBe(201);
    expect((await login(credentials).set('Authorization', authorization)).status).toBe(200);
  });
});

describe('GET /auth/me', () => {
  it('returns the logged-in user, and no password or hash', async () => {
    await createUser();
    const user = await createUser();

    const res = await getMe().set('Authorization', bearerToken(user));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      data: {
        id: user.id,
        username: user.username,
        email: user.email,
        role: 'user',
        createdAt: user.createdAt.toISOString(),
      },
    });
  });

  it('returns 401 without a token, and with an expired one', async () => {
    const missing = await getMe();
    const expired = await getMe().set('Authorization', `Bearer ${expiredToken()}`);

    for (const res of [missing, expired]) {
      expect(res.status).toBe(401);
      expect(res.body).toMatchObject({ error: { code: 'UNAUTHORIZED' } });
    }
  });

  it('returns 401 when the user no longer exists', async () => {
    const user = await createUser();
    await user.deleteOne();

    const res = await getMe().set('Authorization', bearerToken(user));

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ error: { code: 'UNAUTHORIZED' } });
  });
});

describe('PATCH /auth/me', () => {
  const newPassword = 'new-correct-horse';

  /** Registers dana and returns the `Authorization` header value. */
  async function registerAndLogin(): Promise<string> {
    await register(dana);
    const res = await login(credentials);
    return `Bearer ${(res.body as { data: { token: string } }).data.token}`;
  }

  it('returns 200 with the updated user and no password or hash', async () => {
    const authorization = await registerAndLogin();
    const before = await getMe().set('Authorization', authorization);

    const res = await patchMe({ username: 'dana_k', email: 'New@Example.com' }).set(
      'Authorization',
      authorization,
    );

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      data: {
        ...(before.body as { data: object }).data,
        username: 'dana_k',
        email: 'new@example.com',
      },
    });
    expect((await getMe().set('Authorization', authorization)).body).toEqual(res.body);
  });

  it.each([
    ['username', 'USERNAME_TAKEN'],
    ['email', 'EMAIL_TAKEN'],
  ] as const)('returns 409 for a taken %s', async (field, code) => {
    const other = await createUser();
    const authorization = await registerAndLogin();

    const res = await patchMe({ [field]: other[field] }).set('Authorization', authorization);

    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: { code } });
  });

  it.each([
    ['role', { username: 'dana_k', role: 'admin' }],
    ['a user id', { username: 'dana_k', id: '676c0a1f2b3c4d5e6f708091' }],
    ['an empty body', {}],
  ])('returns 400 for %s, and changes nothing', async (_case, body) => {
    const authorization = await registerAndLogin();

    const res = await patchMe(body).set('Authorization', authorization);

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
    expect((await getMe().set('Authorization', authorization)).body).toMatchObject({
      data: { username: 'dana', role: 'user' },
    });
  });

  it('changes the password, so only the new one logs in', async () => {
    const authorization = await registerAndLogin();

    const res = await patchMe({ password: newPassword, currentPassword: dana.password }).set(
      'Authorization',
      authorization,
    );

    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toMatch(/password|horse/i);
    expect((await login({ ...credentials, password: newPassword })).status).toBe(200);
    expect((await login(credentials)).status).toBe(401);
    // The old token stays valid until it expires.
    expect((await getMe().set('Authorization', authorization)).status).toBe(200);
  });

  it.each([
    ['missing', {}, 400, 'VALIDATION_ERROR'],
    ['wrong', { currentPassword: 'wrong-password' }, 401, 'INVALID_CREDENTIALS'],
  ])(
    'keeps the old password when currentPassword is %s',
    async (_case, currentPassword, status, code) => {
      const authorization = await registerAndLogin();

      const res = await patchMe({ password: newPassword, ...currentPassword }).set(
        'Authorization',
        authorization,
      );

      expect(res.status).toBe(status);
      expect(res.body).toMatchObject({ error: { code } });
      expect((await login(credentials)).status).toBe(200);
    },
  );

  it('checks the current password before conflicts', async () => {
    const other = await createUser();
    const authorization = await registerAndLogin();

    const res = await patchMe({
      username: other.username,
      password: newPassword,
      currentPassword: 'wrong-password',
    }).set('Authorization', authorization);

    expect(res.status).toBe(401);
  });

  it('returns 401 without a token, even when the body is invalid', async () => {
    const res = await patchMe({});

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ error: { code: 'UNAUTHORIZED' } });
  });

  it('returns 401 when the user no longer exists', async () => {
    const user = await createUser();
    await user.deleteOne();

    const res = await patchMe({ username: 'dana_k' }).set('Authorization', bearerToken(user));

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ error: { code: 'UNAUTHORIZED' } });
  });
});

describe('Swagger for auth', () => {
  it.each([
    ['/auth/register', 'post', ['201', '400', '409', '500'], false],
    ['/auth/login', 'post', ['200', '400', '401', '500'], false],
    ['/auth/me', 'get', ['200', '400', '401', '500'], true],
    ['/auth/me', 'patch', ['200', '400', '401', '409', '500'], true],
  ])('documents %s %s', async (path, method, statuses, isProtected) => {
    const res = await request(app).get('/api-docs.json');
    const { paths } = res.body as {
      paths: Record<string, Record<string, { responses: object; security?: object[] }>>;
    };
    const operation = paths[path]?.[method];

    expect(operation).toMatchObject({ tags: ['Auth'], summary: expect.any(String) as string });
    expect(Object.keys(operation!.responses).sort()).toEqual(statuses);
    expect(operation!.security).toEqual(isProtected ? [{ bearerAuth: [] }] : undefined);
  });
});
