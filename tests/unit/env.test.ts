import { getEnv, parseAdminEnv, parseEnv } from '../../src/config/env';

const validEnv = {
  MONGODB_URI: 'mongodb://localhost:27017/movie-reviews',
  JWT_SECRET: 'a'.repeat(32),
};

describe('parseEnv', () => {
  it('applies defaults to optional settings', () => {
    expect(parseEnv(validEnv)).toEqual({
      ...validEnv,
      NODE_ENV: 'development',
      PORT: 3000,
      JWT_EXPIRES_IN: '1h',
    });
  });

  it('converts PORT to a number', () => {
    expect(parseEnv({ ...validEnv, PORT: '8080' }).PORT).toBe(8080);
  });

  it.each(['MONGODB_URI', 'JWT_SECRET'])('fails when %s is missing', (name) => {
    expect(() => parseEnv({ ...validEnv, [name]: undefined })).toThrow(name);
  });

  it.each([
    ['MONGODB_URI', 'http://localhost'],
    ['JWT_SECRET', 'a'.repeat(31)],
    ['PORT', 'abc'],
    ['PORT', ''],
    ['PORT', '70000'],
    ['NODE_ENV', 'staging'],
    ['JWT_EXPIRES_IN', 'soon'],
  ])('rejects an invalid %s (%j)', (name, value) => {
    expect(() => parseEnv({ ...validEnv, [name]: value })).toThrow(name);
  });

  it('reports every problem at once', () => {
    expect(() => parseEnv({})).toThrow(/MONGODB_URI[\s\S]*JWT_SECRET/);
  });

  it('never prints the value of a secret', () => {
    expect.assertions(1);
    try {
      parseEnv({ ...validEnv, JWT_SECRET: 'short-secret' });
    } catch (error) {
      expect((error as Error).message).not.toContain('short-secret');
    }
  });
});

describe('getEnv', () => {
  it('reads the process environment once', () => {
    expect(getEnv().NODE_ENV).toBe('test');
    expect(getEnv()).toBe(getEnv());
  });
});

describe('parseAdminEnv', () => {
  const adminEnv = {
    ADMIN_USERNAME: 'admin',
    ADMIN_EMAIL: 'admin@example.com',
    ADMIN_PASSWORD: 'correct-horse',
  };

  it('returns the admin, converted the same way as a registration', () => {
    expect(parseAdminEnv({ ...adminEnv, ADMIN_EMAIL: ' Admin@Example.COM ' })).toEqual({
      username: 'admin',
      email: 'admin@example.com',
      password: 'correct-horse',
    });
  });

  it.each(['ADMIN_USERNAME', 'ADMIN_EMAIL', 'ADMIN_PASSWORD'])(
    'fails when %s is missing or empty',
    (name) => {
      expect(() => parseAdminEnv({ ...adminEnv, [name]: undefined })).toThrow(name);
      expect(() => parseAdminEnv({ ...adminEnv, [name]: '' })).toThrow(name);
    },
  );

  it.each([
    ['ADMIN_USERNAME', 'not allowed!'],
    ['ADMIN_EMAIL', 'admin'],
    ['ADMIN_PASSWORD', 'short'],
  ])('fails when %s breaks the registration rules, without showing its value', (name, value) => {
    const parse = () => parseAdminEnv({ ...adminEnv, [name]: value });

    expect(parse).toThrow(name);
    expect(parse).not.toThrow(value);
  });
});
