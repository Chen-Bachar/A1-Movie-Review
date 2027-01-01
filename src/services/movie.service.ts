import { Types, type PipelineStage } from 'mongoose';
import { Movie, type MovieFields } from '../models/movie.model';
import { Review } from '../models/review.model';
import { AppError } from '../utils/AppError';
import { getDuplicateKeyFields } from '../utils/duplicateKey';
import { escapeRegex } from '../utils/escapeRegex';
import type { AuthUser } from '../utils/jwt';
import type { toMovieResponse } from '../utils/serializers';
import type {
  CreateMovieInput,
  ListMoviesQuery,
  UpdateMovieInput,
} from '../validators/movie.validator';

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

/** `total` counts every movie that matches the filters, not only the ones on this page. */
export async function listMovies(
  query: ListMoviesQuery,
): Promise<{ movies: MovieWithRatings[]; total: number }> {
  const { page, limit, sortBy, order, minRating } = query;
  const direction = order === 'asc' ? 1 : -1;
  // This runs after `addRatings`, so it compares the rounded value that clients see.
  const ratingFilter: PipelineStage[] =
    minRating === undefined ? [] : [{ $match: { averageRating: { $gte: minRating } } }];

  const [result] = await Movie.aggregate<{
    movies: unknown[];
    total: { count: number }[];
  }>([
    { $match: buildFilter(query) },
    ...addRatings,
    ...ratingFilter,
    {
      $facet: {
        // MongoDB sorts null first in ascending order, so unrated movies count as lowest.
        movies: [
          { $sort: { [sortBy]: direction, _id: direction } },
          { $skip: (page - 1) * limit },
          { $limit: limit },
        ],
        total: [{ $count: 'count' }],
      },
    },
    // Strength 2 makes sorting by title ignore letter case.
  ]).collation({ locale: 'en', strength: 2 });

  const movies = await Movie.populate<MovieWithRatings>(result?.movies ?? [], {
    path: 'createdBy',
    select: 'username',
  });
  return { movies, total: result?.total[0]?.count ?? 0 };
}

/** The filters on stored fields. They run first, so fewer ratings need calculating. */
function buildFilter({ title, genre, director, cast, yearFrom, yearTo }: ListMoviesQuery) {
  const contains = (text: string) => new RegExp(escapeRegex(text), 'i');
  return {
    ...(title && { title: contains(title) }),
    ...(genre && { genre }),
    ...(director && { director: contains(director) }),
    ...(cast && { cast: contains(cast) }),
    ...((yearFrom !== undefined || yearTo !== undefined) && {
      releaseYear: {
        ...(yearFrom !== undefined && { $gte: yearFrom }),
        ...(yearTo !== undefined && { $lte: yearTo }),
      },
    }),
  };
}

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

/**
 * Permanently deletes the movie and every review of it. There is no transaction,
 * so the order of the steps matters. See spec.md section 9.
 */
export async function deleteMovie(movieId: string, user: AuthUser): Promise<void> {
  const movie = await Movie.findById(movieId);
  if (!movie) throw movieNotFound();
  assertCanModify(movie, user);

  // Reviews go first, so that a request that fails can simply be repeated.
  await deleteReviewsOf(movieId);
  const deleted = await Movie.findByIdAndDelete(movieId);
  // Another request deleted it first.
  if (!deleted) throw movieNotFound();

  // Removes any review that was added between the two steps above.
  try {
    await deleteReviewsOf(movieId);
  } catch (error) {
    // The movie is already gone, so the request has succeeded.
    console.error(`Could not delete the remaining reviews of movie ${movieId}`, error);
  }
}

async function deleteReviewsOf(movieId: string): Promise<void> {
  await Review.deleteMany({ movie: movieId });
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
