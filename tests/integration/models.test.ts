import { Movie } from '../../src/models/movie.model';
import { Review } from '../../src/models/review.model';
import { User } from '../../src/models/user.model';
import { getDuplicateKeyFields } from '../../src/utils/duplicateKey';
import { createMovie, createReview, createUser } from '../helpers/builders';
import { clearTestDatabase, startTestDatabase, stopTestDatabase } from '../helpers/database';

beforeAll(startTestDatabase);
afterEach(clearTestDatabase);
afterAll(stopTestDatabase);

async function duplicateFields(promise: Promise<unknown>): Promise<string[] | undefined> {
  const error = await promise.then(
    () => undefined,
    (reason: unknown) => reason,
  );
  return getDuplicateKeyFields(error);
}

describe('User model', () => {
  it('gives new users the role "user" and stores the email in lowercase', async () => {
    const user = await createUser({ email: ' Dana@Example.COM ' });

    expect(user).toMatchObject({ role: 'user', email: 'dana@example.com' });
  });

  it('leaves the password hash out of queries unless asked', async () => {
    const { _id } = await createUser();

    expect((await User.findById(_id))?.passwordHash).toBeUndefined();
    expect((await User.findById(_id).select('+passwordHash'))?.passwordHash).toBeDefined();
  });

  it.each([{ role: 'owner' }, { username: 'ab' }, { username: 'a'.repeat(31) }, { email: '' }])(
    'rejects %j',
    async (overrides) => {
      await expect(createUser(overrides as never)).rejects.toThrow('validation failed');
    },
  );

  it('rejects a duplicate username or email, ignoring letter case', async () => {
    await createUser({ username: 'Dana', email: 'dana@example.com' });

    expect(await duplicateFields(createUser({ username: 'dANA' }))).toEqual(['username']);
    expect(await duplicateFields(createUser({ email: 'DANA@example.com' }))).toEqual(['email']);
  });
});

describe('Movie model', () => {
  it('makes cast and description optional', async () => {
    const movie = await createMovie();

    expect(movie.toObject()).toMatchObject({ cast: [], description: '' });
  });

  it('accepts release years from 1 to the current year', async () => {
    const currentYear = new Date().getUTCFullYear();

    await expect(createMovie({ releaseYear: 1 })).resolves.toBeDefined();
    await expect(createMovie({ releaseYear: currentYear })).resolves.toBeDefined();
    await expect(createMovie({ releaseYear: currentYear + 1 })).rejects.toThrow('releaseYear');
  });

  it.each([
    { title: ' ' },
    { title: 'a'.repeat(201) },
    { director: '' },
    { director: 'a'.repeat(101) },
    { releaseYear: 0 },
    { releaseYear: -1 },
    { releaseYear: 2016.5 },
    { genre: [] },
    { genre: ['Unknown'] },
    { genre: ['Drama', 'Drama'] },
    { genre: ['Action', 'Comedy', 'Crime', 'Drama', 'War', 'Horror'] },
    { cast: [''] },
    { cast: Array.from({ length: 51 }, () => 'Someone') },
    { description: 'a'.repeat(2001) },
    { createdBy: null },
  ])('rejects %j', async (overrides) => {
    const { _id } = await createUser();

    await expect(createMovie({ createdBy: _id, ...overrides } as never)).rejects.toThrow(
      'validation failed',
    );
  });

  it('rejects the same title, year and director, ignoring letter case', async () => {
    await createMovie({ title: 'Dune', releaseYear: 2021, director: 'Denis Villeneuve' });

    expect(
      await duplicateFields(
        createMovie({ title: 'DUNE', releaseYear: 2021, director: 'denis villeneuve' }),
      ),
    ).toEqual(['title', 'releaseYear', 'director']);
    await expect(createMovie({ title: 'Dune', releaseYear: 1984 })).resolves.toBeDefined();
  });

  it('never changes the creator', async () => {
    const movie = await createMovie();
    const creator = movie.createdBy;
    movie.createdBy = (await createUser())._id;
    await movie.save();

    expect((await Movie.findById(movie._id))?.createdBy).toEqual(creator);
  });
});

describe('Review model', () => {
  it.each([
    { rating: 0 },
    { rating: 6 },
    { rating: 3.5 },
    { rating: undefined },
    { content: ' ' },
    { content: 'a'.repeat(2001) },
  ])('rejects %j', async (overrides) => {
    await expect(createReview(overrides)).rejects.toThrow('validation failed');
  });

  it('allows one review per user and movie, even when two are saved together', async () => {
    const movie = (await createMovie())._id;
    const user = (await createUser())._id;

    const results = await Promise.allSettled([
      createReview({ movie, user }),
      createReview({ movie, user }),
    ]);

    expect(results.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(await duplicateFields(createReview({ movie, user }))).toEqual(['movie', 'user']);
    await expect(createReview({ movie })).resolves.toBeDefined();
    await expect(createReview({ user })).resolves.toBeDefined();
  });

  it('never changes the movie or author', async () => {
    const review = await createReview();
    const { movie, user } = review;
    review.movie = (await createMovie())._id;
    review.user = (await createUser())._id;
    await review.save();

    expect(await Review.findById(review._id)).toMatchObject({ movie, user });
  });
});

describe('getDuplicateKeyFields', () => {
  it.each([new Error('other'), null, { code: 11000 }])('ignores other errors (%s)', (error) => {
    expect(getDuplicateKeyFields(error)).toBeUndefined();
  });
});
