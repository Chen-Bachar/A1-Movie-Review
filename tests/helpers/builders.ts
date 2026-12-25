import { Movie, type MovieDocument, type MovieFields } from '../../src/models/movie.model';
import { Review, type ReviewDocument, type ReviewFields } from '../../src/models/review.model';
import { User, type UserDocument, type UserFields } from '../../src/models/user.model';
import { signToken } from '../../src/utils/jwt';

let counter = 0;

/** Saves a user directly. The password hash is fake, so this user cannot log in. */
export function createUser(overrides: Partial<UserFields> = {}): Promise<UserDocument> {
  counter += 1;
  return User.create({
    username: `user_${counter}`,
    email: `user_${counter}@example.com`,
    passwordHash: 'not-a-real-hash',
    ...overrides,
  });
}

/** Saves a movie directly, with a new creator unless one is given. */
export async function createMovie(overrides: Partial<MovieFields> = {}): Promise<MovieDocument> {
  counter += 1;
  return Movie.create({
    title: `Movie ${counter}`,
    releaseYear: 2016,
    genre: ['Drama'],
    director: 'Denis Villeneuve',
    createdBy: overrides.createdBy ?? (await createUser())._id,
    ...overrides,
  });
}

/** Saves a review directly, with a new movie and author unless they are given. */
export async function createReview(overrides: Partial<ReviewFields> = {}): Promise<ReviewDocument> {
  return Review.create({
    movie: overrides.movie ?? (await createMovie())._id,
    user: overrides.user ?? (await createUser())._id,
    rating: 4,
    content: 'Worth watching.',
    ...overrides,
  });
}

/** The `Authorization` header value for requests made as this user. */
export function bearerToken(user: UserDocument): string {
  return `Bearer ${signToken({ id: user.id, role: user.role })}`;
}
