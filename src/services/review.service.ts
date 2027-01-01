import type { Types } from 'mongoose';
import { Movie } from '../models/movie.model';
import { Review, type ReviewFields } from '../models/review.model';
import type { UserFields } from '../models/user.model';
import { AppError } from '../utils/AppError';
import { getDuplicateKeyFields } from '../utils/duplicateKey';
import type { AuthUser } from '../utils/jwt';
import { buildPaginationMeta } from '../utils/pagination';
import { toReviewResponse } from '../utils/serializers';
import type { Pagination } from '../validators/common.validator';
import type { CreateReviewInput, UpdateReviewInput } from '../validators/review.validator';

interface WithAuthor {
  user: Pick<UserFields, 'username'> & { _id: Types.ObjectId };
}

export async function createReview(movieId: string, userId: string, input: CreateReviewInput) {
  await assertMovieExists(movieId);
  const review = await saveReview(movieId, userId, input);

  // The movie may have been deleted while the review was being saved.
  if (!(await Movie.exists({ _id: movieId }))) {
    await Review.deleteOne({ _id: review._id });
    throw movieNotFound();
  }
  return toReviewResponse(await review.populate<WithAuthor>('user', 'username'));
}

export async function listReviews(movieId: string, { page, limit }: Pagination) {
  await assertMovieExists(movieId);

  const [reviews, total] = await Promise.all([
    Review.find({ movie: movieId })
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate<WithAuthor>('user', 'username'),
    Review.countDocuments({ movie: movieId }),
  ]);
  return { data: reviews.map(toReviewResponse), meta: buildPaginationMeta({ page, limit }, total) };
}

/** Only the author may update. An admin may not, because a review is a personal opinion. */
export async function updateReview(reviewId: string, changes: UpdateReviewInput, user: AuthUser) {
  const review = await Review.findById(reviewId);
  if (!review) throw reviewNotFound();
  if (!isAuthor(review, user)) throw forbidden('Only the author can update this review');

  const updated = await Review.findByIdAndUpdate(reviewId, changes, {
    returnDocument: 'after',
    runValidators: true,
  }).populate<WithAuthor>('user', 'username');
  // Someone may have deleted the review after the first check.
  if (!updated) throw reviewNotFound();
  return toReviewResponse(updated);
}

export async function deleteReview(reviewId: string, user: AuthUser): Promise<void> {
  const review = await Review.findById(reviewId);
  if (!review) throw reviewNotFound();
  if (!isAuthor(review, user) && user.role !== 'admin') {
    throw forbidden('Only the author or an admin can delete this review');
  }

  const { deletedCount } = await Review.deleteOne({ _id: reviewId });
  // Another request may have deleted the review after the first check.
  if (deletedCount === 0) throw reviewNotFound();
}

function isAuthor(review: Pick<ReviewFields, 'user'>, user: AuthUser): boolean {
  return review.user.toString() === user.id;
}

/** The unique index allows one review per user and movie, even when two arrive together. */
async function saveReview(movieId: string, userId: string, input: CreateReviewInput) {
  try {
    return await Review.create({ ...input, movie: movieId, user: userId });
  } catch (error) {
    if (!getDuplicateKeyFields(error)) throw error;
    throw new AppError(409, 'REVIEW_EXISTS', 'You have already reviewed this movie');
  }
}

async function assertMovieExists(movieId: string): Promise<void> {
  if (!(await Movie.exists({ _id: movieId }))) throw movieNotFound();
}

function movieNotFound(): AppError {
  return new AppError(404, 'MOVIE_NOT_FOUND', 'Movie not found');
}

function reviewNotFound(): AppError {
  return new AppError(404, 'REVIEW_NOT_FOUND', 'Review not found');
}

function forbidden(message: string): AppError {
  return new AppError(403, 'FORBIDDEN', message);
}
