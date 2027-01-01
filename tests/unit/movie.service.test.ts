import { mongo, Types } from 'mongoose';
import type { Role } from '../../src/constants/roles';
import { Movie } from '../../src/models/movie.model';
import { Review } from '../../src/models/review.model';
import {
  createMovie,
  deleteMovie,
  getMovie,
  listMovies,
  updateMovie,
} from '../../src/services/movie.service';

const movieId = '676c0b2f2b3c4d5e6f708092';
const creatorId = '676c0a1f2b3c4d5e6f708091';
const otherUserId = '676c0a1f2b3c4d5e6f708099';

const input = {
  title: 'Arrival',
  releaseYear: 2016,
  genre: ['Drama' as const],
  director: 'Denis Villeneuve',
  cast: [],
  description: '',
};

const movieWithRatings = {
  _id: new Types.ObjectId(movieId),
  ...input,
  createdBy: { _id: new Types.ObjectId(creatorId), username: 'dana' },
  averageRating: 4.3,
  reviewCount: 3,
};

const duplicateKeyError = new mongo.MongoServerError({
  code: 11000,
  keyPattern: { title: 1, releaseYear: 1, director: 1 },
});

/** Mocks the two calls that load a movie with its ratings and creator. */
function mockMovieWithRatings(movies: unknown[] = [movieWithRatings]) {
  jest.spyOn(Movie, 'populate').mockResolvedValue(movies as never);
  return jest.spyOn(Movie, 'aggregate').mockResolvedValue(movies);
}

function mockStoredMovie(movie: unknown = { createdBy: new Types.ObjectId(creatorId) }) {
  return jest.spyOn(Movie, 'findById').mockResolvedValue(movie);
}

function mockUpdate() {
  return jest.spyOn(Movie, 'findByIdAndUpdate').mockResolvedValue({ _id: movieId });
}

describe('getMovie', () => {
  it('returns the movie with its ratings and creator', async () => {
    mockMovieWithRatings();

    await expect(getMovie(movieId)).resolves.toEqual(movieWithRatings);
  });

  it('looks the movie up by ObjectId, because aggregate() does not convert strings', async () => {
    const aggregate = mockMovieWithRatings();

    await getMovie(movieId);

    const match = aggregate.mock.calls[0]?.[0]?.[0];
    expect(match).toEqual({ $match: { _id: new Types.ObjectId(movieId) } });
  });

  it('gives 404 when the movie does not exist', async () => {
    mockMovieWithRatings([]);

    await expect(getMovie(movieId)).rejects.toMatchObject({ status: 404, code: 'MOVIE_NOT_FOUND' });
  });
});

describe('createMovie', () => {
  it('saves the movie with the given user as its creator and returns it with ratings', async () => {
    const create = jest
      .spyOn(Movie, 'create')
      .mockResolvedValue({ _id: new Types.ObjectId(movieId), id: movieId } as never);
    mockMovieWithRatings();

    await expect(createMovie(input, creatorId)).resolves.toEqual(movieWithRatings);
    expect(create).toHaveBeenCalledWith({ ...input, createdBy: creatorId });
  });

  it('gives 409 for a duplicate movie', async () => {
    jest.spyOn(Movie, 'create').mockRejectedValue(duplicateKeyError);

    await expect(createMovie(input, creatorId)).rejects.toMatchObject({
      status: 409,
      code: 'MOVIE_EXISTS',
    });
  });

  it('passes on any other error', async () => {
    const error = new Error('connection lost');
    jest.spyOn(Movie, 'create').mockRejectedValue(error);

    await expect(createMovie(input, creatorId)).rejects.toBe(error);
  });
});

describe('updateMovie', () => {
  const changes = { description: 'Updated description.' };

  it.each<[string, { id: string; role: Role }]>([
    ['the creator', { id: creatorId, role: 'user' }],
    ['an admin', { id: otherUserId, role: 'admin' }],
  ])('lets %s update, changing only the fields sent', async (_name, user) => {
    mockStoredMovie();
    mockMovieWithRatings();
    const update = mockUpdate();

    await expect(updateMovie(movieId, changes, user)).resolves.toEqual(movieWithRatings);
    expect(update).toHaveBeenCalledWith(movieId, changes, { runValidators: true });
  });

  it('gives 403 to another user and changes nothing', async () => {
    mockStoredMovie();
    const update = mockUpdate();

    await expect(
      updateMovie(movieId, changes, { id: otherUserId, role: 'user' }),
    ).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' });
    expect(update).not.toHaveBeenCalled();
  });

  it.each<Role>(['user', 'admin'])(
    'gives 404 to a %s when the movie does not exist',
    async (role) => {
      mockStoredMovie(null);
      const update = mockUpdate();

      await expect(updateMovie(movieId, changes, { id: otherUserId, role })).rejects.toMatchObject({
        status: 404,
        code: 'MOVIE_NOT_FOUND',
      });
      expect(update).not.toHaveBeenCalled();
    },
  );

  it('gives 404 when the movie is deleted during the update', async () => {
    mockStoredMovie();
    mockUpdate().mockResolvedValue(null);

    await expect(
      updateMovie(movieId, changes, { id: creatorId, role: 'user' }),
    ).rejects.toMatchObject({ status: 404, code: 'MOVIE_NOT_FOUND' });
  });

  it('gives 409 when the change duplicates another movie', async () => {
    mockStoredMovie();
    mockUpdate().mockRejectedValue(duplicateKeyError);

    await expect(
      updateMovie(movieId, { title: 'Dune' }, { id: creatorId, role: 'user' }),
    ).rejects.toMatchObject({ status: 409, code: 'MOVIE_EXISTS' });
  });

  it('passes on any other error', async () => {
    const error = new Error('connection lost');
    mockStoredMovie();
    mockUpdate().mockRejectedValue(error);

    await expect(updateMovie(movieId, changes, { id: creatorId, role: 'user' })).rejects.toBe(
      error,
    );
  });
});

describe('listMovies', () => {
  const query = { page: 1, limit: 10, sortBy: 'createdAt' as const, order: 'desc' as const };

  function mockList(movies: unknown[] = [movieWithRatings], total = movies.length) {
    jest.spyOn(Movie, 'populate').mockResolvedValue(movies as never);
    const result = { movies, total: total > 0 ? [{ count: total }] : [] };
    const collation = jest.fn().mockResolvedValue([result]);
    const aggregate = jest.spyOn(Movie, 'aggregate').mockReturnValue({ collation } as never);
    const stages = () => aggregate.mock.calls[0]?.[0] as unknown as Record<string, unknown>[];
    return { collation, stages };
  }

  /** The stages that cut out one page, from inside `$facet`. */
  function pageStages(stages: Record<string, unknown>[]) {
    const facet = stages.at(-1)?.$facet as { movies: unknown[]; total: unknown[] };
    return facet.movies;
  }

  it('returns the page of movies with the total of all matches', async () => {
    mockList([movieWithRatings], 42);

    await expect(listMovies(query)).resolves.toEqual({ movies: [movieWithRatings], total: 42 });
  });

  it('returns a total of 0 when nothing matches', async () => {
    mockList([]);

    await expect(listMovies(query)).resolves.toEqual({ movies: [], total: 0 });
  });

  it('sorts with ties broken by _id in the same direction, ignoring letter case', async () => {
    const { collation, stages } = mockList();

    await listMovies({ ...query, sortBy: 'title', order: 'asc', page: 3, limit: 5 });

    expect(pageStages(stages())).toEqual([
      { $sort: { title: 1, _id: 1 } },
      { $skip: 10 },
      { $limit: 5 },
    ]);
    expect(collation).toHaveBeenCalledWith({ locale: 'en', strength: 2 });
  });

  it('combines the filters and matches search text literally', async () => {
    const { stages } = mockList();

    await listMovies({
      ...query,
      title: '.*',
      genre: 'Drama',
      director: '(',
      cast: 'Amy',
      yearFrom: 2010,
      yearTo: 2020,
    });

    expect(stages()[0]).toEqual({
      $match: {
        title: /\.\*/i,
        genre: 'Drama',
        director: /\(/i,
        cast: /Amy/i,
        releaseYear: { $gte: 2010, $lte: 2020 },
      },
    });
  });

  it('filters by minRating after the rating is calculated and rounded', async () => {
    const { stages } = mockList();

    await listMovies({ ...query, minRating: 4 });

    const pipeline = stages();
    const ratingAt = pipeline.findIndex((stage) => '$set' in stage);
    const filterAt = pipeline.findIndex(
      (stage) => JSON.stringify(stage) === '{"$match":{"averageRating":{"$gte":4}}}',
    );
    expect(ratingAt).toBeGreaterThan(-1);
    expect(filterAt).toBeGreaterThan(ratingAt);
  });
});

describe('deleteMovie', () => {
  const creator = { id: creatorId, role: 'user' as Role };
  const notFound = { status: 404, code: 'MOVIE_NOT_FOUND' };

  /** Mocks the deletes, and records the order in which they run. */
  function mockDeletes() {
    const steps: string[] = [];
    const reviews = jest.spyOn(Review, 'deleteMany').mockImplementation((() => {
      steps.push('reviews');
      return Promise.resolve({ deletedCount: 1 });
    }) as never);
    const movie = jest.spyOn(Movie, 'findByIdAndDelete').mockImplementation((() => {
      steps.push('movie');
      return Promise.resolve({ _id: movieId });
    }) as never);
    return { steps, reviews, movie };
  }

  it('deletes the reviews, then the movie, then the reviews again', async () => {
    mockStoredMovie();
    const { steps, reviews, movie } = mockDeletes();

    await deleteMovie(movieId, creator);

    expect(steps).toEqual(['reviews', 'movie', 'reviews']);
    expect(reviews.mock.calls).toEqual([[{ movie: movieId }], [{ movie: movieId }]]);
    expect(movie).toHaveBeenCalledWith(movieId);
  });

  it('lets an admin delete a movie of another user', async () => {
    mockStoredMovie();
    const { steps } = mockDeletes();

    await deleteMovie(movieId, { id: otherUserId, role: 'admin' });

    expect(steps).toHaveLength(3);
  });

  it('gives 403 to another user and deletes nothing', async () => {
    mockStoredMovie();
    const { steps } = mockDeletes();

    await expect(deleteMovie(movieId, { id: otherUserId, role: 'user' })).rejects.toMatchObject({
      status: 403,
      code: 'FORBIDDEN',
    });
    expect(steps).toEqual([]);
  });

  it('gives 404 and deletes nothing when the movie does not exist', async () => {
    mockStoredMovie(null);
    const { steps } = mockDeletes();

    await expect(deleteMovie(movieId, creator)).rejects.toMatchObject(notFound);
    expect(steps).toEqual([]);
  });

  it('keeps the movie when deleting its reviews fails', async () => {
    mockStoredMovie();
    const { reviews, movie } = mockDeletes();
    const error = new Error('connection lost');
    reviews.mockRejectedValueOnce(error);

    await expect(deleteMovie(movieId, creator)).rejects.toBe(error);
    expect(movie).not.toHaveBeenCalled();
  });

  it('passes on the error when deleting the movie fails', async () => {
    mockStoredMovie();
    const { movie } = mockDeletes();
    const error = new Error('connection lost');
    movie.mockRejectedValueOnce(error);

    await expect(deleteMovie(movieId, creator)).rejects.toBe(error);
  });

  it('still succeeds, and logs the error, when the second review cleanup fails', async () => {
    mockStoredMovie();
    const { reviews } = mockDeletes();
    const error = new Error('connection lost');
    reviews.mockResolvedValueOnce({ deletedCount: 1 } as never).mockRejectedValueOnce(error);
    const log = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    await expect(deleteMovie(movieId, creator)).resolves.toBeUndefined();
    expect(log).toHaveBeenCalledWith(expect.any(String), error);
  });

  it('gives 404 when another request deleted the movie first', async () => {
    mockStoredMovie();
    const { movie } = mockDeletes();
    movie.mockResolvedValueOnce(null);

    await expect(deleteMovie(movieId, creator)).rejects.toMatchObject(notFound);
  });
});
