import { Types, type PipelineStage } from 'mongoose';
import { Movie, type MovieFields } from '../models/movie.model';
import { Review } from '../models/review.model';
import { AppError } from '../utils/AppError';
import { getDuplicateKeyFields } from '../utils/duplicateKey';
import type { AuthUser } from '../utils/jwt';
import type { toMovieResponse } from '../utils/serializers';
import type { CreateMovieInput, UpdateMovieInput } from '../validators/movie.validator';

type MovieWithRatings = Parameters<typeof toMovieResponse>[0];

/** Adds `averageRating` and `reviewCount`, calculated from the movie's current reviews. */
const addRatings: PipelineStage[] = [
  {
    $lookup: {
      from: Review.collection.name,
      localField: '_id',
      foreignField: 'movie',
      as: 'reviews',
    },
  },
  {
    $set: {
      reviewCount: { $size: '$reviews' },
      averageRating: {
        $cond: [
          { $eq: [{ $size: '$reviews' }, 0] },
          null,
          // `$round` would turn 4.25 into 4.2, because it rounds halves to the nearest even digit.
          {
            $divide: [
              { $floor: { $add: [{ $multiply: [{ $avg: '$reviews.rating' }, 10] }, 0.5] } },
              10,
            ],
          },
        ],
      },
    },
  },
  { $unset: 'reviews' },
];

export async function getMovie(movieId: string): Promise<MovieWithRatings> {
  const movies = await Movie.aggregate([
    { $match: { _id: new Types.ObjectId(movieId) } },
    ...addRatings,
  ]);
  const [movie] = await Movie.populate<MovieWithRatings>(movies, {
    path: 'createdBy',
    select: 'username',
  });
  if (!movie) throw movieNotFound();
  return movie;
}

export async function createMovie(
  input: CreateMovieInput,
  creatorId: string,
): Promise<MovieWithRatings> {
  const movie = await rejectDuplicate(Movie.create({ ...input, createdBy: creatorId }));
  return getMovie(movie.id);
}

export async function updateMovie(
  movieId: string,
  changes: UpdateMovieInput,
  user: AuthUser,
): Promise<MovieWithRatings> {
  const movie = await Movie.findById(movieId);
  if (!movie) throw movieNotFound();
  assertCanModify(movie, user);

  const updated = await rejectDuplicate(
    Movie.findByIdAndUpdate(movieId, changes, { runValidators: true }),
  );
  // Someone may have deleted the movie after the first check.
  if (!updated) throw movieNotFound();
  return getMovie(movieId);
}

function assertCanModify(movie: Pick<MovieFields, 'createdBy'>, user: AuthUser): void {
  if (user.role === 'admin' || movie.createdBy.toString() === user.id) return;
  throw new AppError(403, 'FORBIDDEN', 'Only the creator or an admin can change this movie');
}

/** The unique index finds duplicates, which also works when two requests arrive together. */
async function rejectDuplicate<T>(operation: PromiseLike<T>): Promise<T> {
  try {
    return await operation;
  } catch (error) {
    if (!getDuplicateKeyFields(error)) throw error;
    throw new AppError(
      409,
      'MOVIE_EXISTS',
      'A movie with this title, release year and director already exists',
    );
  }
}

function movieNotFound(): AppError {
  return new AppError(404, 'MOVIE_NOT_FOUND', 'Movie not found');
}
