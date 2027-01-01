import { Types } from 'mongoose';
import { Movie } from '../../src/models/movie.model';
import { Review } from '../../src/models/review.model';
import { createMovie, getMovie, updateMovie } from '../../src/services/movie.service';
import { createMovie as saveMovie, createReview, createUser } from '../helpers/builders';
import { clearTestDatabase, startTestDatabase, stopTestDatabase } from '../helpers/database';

beforeAll(startTestDatabase);
afterEach(clearTestDatabase);
afterAll(stopTestDatabase);

const dune = {
  title: 'Dune',
  releaseYear: 2021,
  genre: ['Sci-Fi' as const],
  director: 'Denis Villeneuve',
  cast: ['Zendaya'],
  description: 'A desert planet.',
};

const conflict = { status: 409, code: 'MOVIE_EXISTS' };
const notFound = { status: 404, code: 'MOVIE_NOT_FOUND' };

describe('creating a movie', () => {
  it('returns the saved movie with its creator and no ratings', async () => {
    const user = await createUser({ username: 'dana' });

    const movie = await createMovie(dune, user.id);

    expect(movie).toMatchObject({ ...dune, averageRating: null, reviewCount: 0 });
    expect(movie.createdBy).toMatchObject({ _id: user._id, username: 'dana' });
    expect(await Movie.countDocuments()).toBe(1);
  });

  it('rejects a duplicate in different letter case, but accepts another year', async () => {
    const user = await createUser();
    await createMovie(dune, user.id);

    await expect(
      createMovie({ ...dune, title: 'DUNE', director: 'denis villeneuve' }, user.id),
    ).rejects.toMatchObject(conflict);
    await expect(createMovie({ ...dune, releaseYear: 1984 }, user.id)).resolves.toBeDefined();
  });

  it('saves only one of two identical movies sent together', async () => {
    const user = await createUser();

    const results = await Promise.allSettled([
      createMovie(dune, user.id),
      createMovie(dune, user.id),
    ]);

    expect(results.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(await Movie.countDocuments()).toBe(1);
  });
});

describe('ratings', () => {
  it.each([
    { ratings: [], averageRating: null, reviewCount: 0 },
    { ratings: [4], averageRating: 4, reviewCount: 1 },
    { ratings: [5, 4, 4], averageRating: 4.3, reviewCount: 3 },
    { ratings: [5, 4, 4, 4], averageRating: 4.3, reviewCount: 4 },
  ])('for $ratings are $averageRating and $reviewCount', async ({ ratings, ...expected }) => {
    const movie = await saveMovie();
    for (const rating of ratings) await createReview({ movie: movie._id, rating });
    // A review of another movie must not count.
    await createReview({ rating: 1 });

    expect(await getMovie(movie.id)).toMatchObject(expected);
  });

  it('follow every review change, and return to null after the last one is deleted', async () => {
    const movie = await saveMovie();
    const first = await createReview({ movie: movie._id, rating: 5 });
    const second = await createReview({ movie: movie._id, rating: 2 });
    expect(await getMovie(movie.id)).toMatchObject({ averageRating: 3.5, reviewCount: 2 });

    await Review.updateOne({ _id: second._id }, { rating: 4 });
    expect(await getMovie(movie.id)).toMatchObject({ averageRating: 4.5, reviewCount: 2 });

    await Review.deleteOne({ _id: first._id });
    expect(await getMovie(movie.id)).toMatchObject({ averageRating: 4, reviewCount: 1 });

    await Review.deleteOne({ _id: second._id });
    expect(await getMovie(movie.id)).toMatchObject({ averageRating: null, reviewCount: 0 });
  });
});

describe('getting a movie', () => {
  it('gives 404 for an unknown id', async () => {
    await expect(getMovie(new Types.ObjectId().toString())).rejects.toMatchObject(notFound);
  });
});

describe('updating a movie', () => {
  it('changes only the fields sent, replaces lists and keeps the ratings', async () => {
    const user = await createUser();
    const { _id } = await createMovie(dune, user.id);
    await createReview({ movie: _id, rating: 5 });

    const updated = await updateMovie(_id.toString(), { cast: ['Oscar Isaac'] }, user);

    expect(updated).toMatchObject({
      ...dune,
      cast: ['Oscar Isaac'],
      averageRating: 5,
      reviewCount: 1,
    });
    expect(updated.createdBy._id).toEqual(user._id);
  });

  it('rejects a change that duplicates another movie in different letter case', async () => {
    const user = await createUser();
    await createMovie(dune, user.id);
    const other = await createMovie({ ...dune, title: 'Arrival' }, user.id);

    await expect(updateMovie(other._id.toString(), { title: 'dUNE' }, user)).rejects.toMatchObject(
      conflict,
    );
    expect(await getMovie(other._id.toString())).toMatchObject({ title: 'Arrival' });
  });

  it('accepts a change to the letter case of its own title', async () => {
    const user = await createUser();
    const { _id } = await createMovie(dune, user.id);

    await expect(updateMovie(_id.toString(), { title: 'DUNE' }, user)).resolves.toMatchObject({
      title: 'DUNE',
    });
  });

  it('gives 404 and does not recreate a movie that is deleted during the update', async () => {
    const user = await createUser();
    const movie = await saveMovie({ createdBy: user._id });
    // Deletes the movie at the exact point between the permission check and the update.
    jest.spyOn(Movie, 'findById').mockImplementationOnce((async () => {
      await Movie.deleteOne({ _id: movie._id });
      return movie;
    }) as never);

    await expect(updateMovie(movie.id, { title: 'Too late' }, user)).rejects.toMatchObject(
      notFound,
    );
    expect(await Movie.countDocuments()).toBe(0);
  });
});
