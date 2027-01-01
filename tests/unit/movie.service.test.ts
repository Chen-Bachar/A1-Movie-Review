import { mongo, Types } from 'mongoose';
import type { Role } from '../../src/constants/roles';
import { Movie } from '../../src/models/movie.model';
import { createMovie, getMovie, updateMovie } from '../../src/services/movie.service';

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
