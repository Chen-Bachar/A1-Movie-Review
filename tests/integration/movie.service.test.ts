import { Types } from 'mongoose';
import { Movie } from '../../src/models/movie.model';
import { Review } from '../../src/models/review.model';
import {
  createMovie,
  deleteMovie,
  getMovie,
  listMovies,
  updateMovie,
} from '../../src/services/movie.service';
import { listMoviesQuerySchema } from '../../src/validators/movie.validator';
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

describe('listing movies', () => {
  /** Runs a search the way the API does, from query string values. */
  async function search(query: Record<string, string> = {}) {
    const { movies, total } = await listMovies(listMoviesQuerySchema.parse(query));
    return { titles: movies.map((movie) => movie.title), total, movies };
  }

  async function rated(title: string, ratings: number[], releaseYear = 2000) {
    const movie = await saveMovie({ title, releaseYear });
    for (const rating of ratings) await createReview({ movie: movie._id, rating });
  }

  describe('filters', () => {
    beforeEach(async () => {
      await saveMovie({
        title: 'Arrival',
        releaseYear: 2016,
        genre: ['Drama', 'Sci-Fi'],
        director: 'Denis Villeneuve',
        cast: ['Amy Adams', 'Jeremy Renner'],
      });
      await saveMovie({
        title: 'Heat',
        releaseYear: 1995,
        genre: ['Crime'],
        director: 'Michael Mann',
        cast: ['Al Pacino'],
      });
      await saveMovie({
        title: 'What (.*) Now?',
        releaseYear: 2010,
        genre: ['Drama'],
        director: 'Jane Doe',
        cast: [],
      });
    });

    it.each([
      [{ title: 'rriv' }, ['Arrival']],
      [{ title: 'HEAT' }, ['Heat']],
      [{ title: '.*' }, ['What (.*) Now?']],
      [{ title: '(' }, ['What (.*) Now?']],
      [{ genre: 'Drama' }, ['What (.*) Now?', 'Arrival']],
      [{ director: 'villen' }, ['Arrival']],
      [{ cast: 'pacino' }, ['Heat']],
      [{ yearFrom: '2010' }, ['What (.*) Now?', 'Arrival']],
      [{ yearTo: '2010' }, ['What (.*) Now?', 'Heat']],
      [{ yearFrom: '1995', yearTo: '1995' }, ['Heat']],
      [{ genre: 'Drama', yearFrom: '2011', cast: 'amy' }, ['Arrival']],
      [{ genre: 'Crime', director: 'Villeneuve' }, []],
    ])('%j finds %j', async (query, titles) => {
      const result = await search(query);

      // The default order is newest first.
      expect(result.titles).toEqual(titles);
      expect(result.total).toBe(titles.length);
    });

    it('returns each movie with its creator and ratings', async () => {
      const { movies } = await search({ title: 'Heat' });

      expect(movies[0]).toMatchObject({ averageRating: null, reviewCount: 0 });
      expect(movies[0]?.createdBy.username).toEqual(expect.any(String));
    });
  });

  describe('sorting', () => {
    beforeEach(async () => {
      await rated('banana', [3, 3], 2001);
      await rated('Cherry', [5], 2003);
      await rated('apple', [4, 4, 4], 2002);
      await rated('Date', [], 2000);
    });

    it.each([
      ['createdAt', ['banana', 'Cherry', 'apple', 'Date']],
      ['title', ['apple', 'banana', 'Cherry', 'Date']],
      ['releaseYear', ['Date', 'banana', 'apple', 'Cherry']],
      ['averageRating', ['Date', 'banana', 'apple', 'Cherry']],
      ['reviewCount', ['Date', 'Cherry', 'banana', 'apple']],
    ])('by %s works in both directions', async (sortBy, ascending) => {
      expect((await search({ sortBy, order: 'asc' })).titles).toEqual(ascending);
      expect((await search({ sortBy, order: 'desc' })).titles).toEqual([...ascending].reverse());
    });
  });

  describe('minRating', () => {
    beforeEach(async () => {
      await rated('From 4.25', [5, 4, 4, 4]);
      await rated('Exactly 4', [4]);
      await rated('Unrated', []);
    });

    it.each([
      ['4.3', ['From 4.25']],
      ['4.31', []],
      ['4', ['Exactly 4', 'From 4.25']],
      ['1', ['Exactly 4', 'From 4.25']],
    ])('%s compares the rounded average', async (minRating, titles) => {
      const result = await search({ minRating });

      expect(result.titles).toEqual(titles);
      expect(result.total).toBe(titles.length);
    });
  });

  it('treats equal rounded averages as a tie, broken by id', async () => {
    await rated('Older, from 4.33', [5, 4, 4]);
    await rated('Newer, from 4.25', [5, 4, 4, 4]);

    expect((await search({ sortBy: 'averageRating' })).titles).toEqual([
      'Newer, from 4.25',
      'Older, from 4.33',
    ]);
  });

  it('pages without repeats, with the same total on every page and past the end', async () => {
    for (let index = 0; index < 5; index += 1) await saveMovie({ genre: ['War'] });
    await saveMovie({ genre: ['Comedy'] });
    const query = { genre: 'War', sortBy: 'releaseYear', limit: '2' };

    const pages = [];
    for (const page of ['1', '2', '3', '4']) pages.push(await search({ ...query, page }));

    expect(pages.map((page) => page.titles.length)).toEqual([2, 2, 1, 0]);
    expect(pages.map((page) => page.total)).toEqual([5, 5, 5, 5]);
    expect(new Set(pages.flatMap((page) => page.titles)).size).toBe(5);
  });

  it('returns an empty page for a very large page number', async () => {
    await saveMovie();

    await expect(
      search({ page: String(Number.MAX_SAFE_INTEGER), limit: '100' }),
    ).resolves.toMatchObject({ titles: [], total: 1 });
  });
});

describe('deleting a movie', () => {
  /** A movie with two reviews by other users. */
  async function reviewedMovie() {
    const creator = await createUser();
    const movie = await saveMovie({ createdBy: creator._id });
    await createReview({ movie: movie._id });
    await createReview({ movie: movie._id });
    return { creator, movie };
  }

  it('deletes its reviews and leaves the reviews of other movies', async () => {
    const { creator, movie } = await reviewedMovie();
    const other = await createReview();

    await deleteMovie(movie.id, creator);

    await expect(getMovie(movie.id)).rejects.toMatchObject(notFound);
    expect((await Review.find()).map((review) => review.id)).toEqual([other.id]);
  });

  it('leaves the movie unrated after step 2 fails, and succeeds when repeated', async () => {
    const { creator, movie } = await reviewedMovie();
    jest.spyOn(Movie, 'findByIdAndDelete').mockRejectedValueOnce(new Error('forced failure'));

    await expect(deleteMovie(movie.id, creator)).rejects.toThrow('forced failure');
    expect(await getMovie(movie.id)).toMatchObject({ averageRating: null, reviewCount: 0 });

    await deleteMovie(movie.id, creator);
    expect(await Movie.countDocuments()).toBe(0);
  });

  it('removes a review that is saved between steps 1 and 2', async () => {
    const { creator, movie } = await reviewedMovie();
    const deleteById = Movie.findByIdAndDelete.bind(Movie);
    // Saves a review at the exact point after the first cleanup.
    jest.spyOn(Movie, 'findByIdAndDelete').mockImplementationOnce((async (id: string) => {
      await createReview({ movie: movie._id });
      expect(await Review.countDocuments()).toBe(1);
      return deleteById(id);
    }) as never);

    await deleteMovie(movie.id, creator);

    expect(await Movie.countDocuments()).toBe(0);
    expect(await Review.countDocuments()).toBe(0);
  });
});
