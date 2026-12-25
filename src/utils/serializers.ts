import type { Types } from 'mongoose';
import type { MovieFields } from '../models/movie.model';
import type { ReviewFields } from '../models/review.model';
import type { UserFields } from '../models/user.model';

type WithId<T> = T & { _id: Types.ObjectId };

/** The part of a user that is public. Load it with `.populate('createdBy', 'username')`. */
type UserSummary = WithId<Pick<UserFields, 'username'>>;

type MovieWithRatings = WithId<Omit<MovieFields, 'createdBy'>> & {
  createdBy: UserSummary;
  averageRating: number | null;
  reviewCount: number;
};

type ReviewWithAuthor = WithId<Omit<ReviewFields, 'user'>> & { user: UserSummary };

// Each function lists its fields, so a new database field never reaches clients by accident.

function toUserSummary({ _id, username }: UserSummary) {
  return { id: _id.toString(), username };
}

/** Includes the email, so use it only for the logged-in user's own account. */
export function toUserResponse(user: WithId<Omit<UserFields, 'passwordHash'>>) {
  return {
    ...toUserSummary(user),
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

export function toMovieResponse(movie: MovieWithRatings) {
  return {
    id: movie._id.toString(),
    title: movie.title,
    releaseYear: movie.releaseYear,
    genre: movie.genre,
    director: movie.director,
    cast: movie.cast,
    description: movie.description,
    createdBy: toUserSummary(movie.createdBy),
    averageRating: movie.averageRating,
    reviewCount: movie.reviewCount,
    createdAt: movie.createdAt,
    updatedAt: movie.updatedAt,
  };
}

export function toReviewResponse(review: ReviewWithAuthor) {
  return {
    id: review._id.toString(),
    movieId: review.movie.toString(),
    user: toUserSummary(review.user),
    rating: review.rating,
    content: review.content,
    createdAt: review.createdAt,
    updatedAt: review.updatedAt,
  };
}
