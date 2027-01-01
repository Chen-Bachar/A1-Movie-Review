import { mongo, Types } from 'mongoose';
import { Movie } from '../../src/models/movie.model';
import { Review } from '../../src/models/review.model';
import { createReview, listReviews } from '../../src/services/review.service';

const movieId = '676c0b2f2b3c4d5e6f708092';
const userId = '676c0a1f2b3c4d5e6f708091';
const reviewId = '676c0c3f2b3c4d5e6f708093';
const input = { rating: 5, content: 'Thoughtful and beautifully shot.' };

const movieNotFound = { status: 404, code: 'MOVIE_NOT_FOUND' };

/** Each value answers one check of whether the movie exists. */
function mockMovieExists(...answers: boolean[]) {
  const exists = jest.spyOn(Movie, 'exists');
  for (const answer of answers) {
    exists.mockResolvedValueOnce((answer ? { _id: movieId } : null) as never);
  }
  return exists;
}

function mockCreate() {
  const saved = {
    _id: new Types.ObjectId(reviewId),
    movie: new Types.ObjectId(movieId),
    ...input,
  };
  const populate = jest.fn().mockResolvedValue({
    ...saved,
    user: { _id: new Types.ObjectId(userId), username: 'dana' },
  });
  return jest.spyOn(Review, 'create').mockResolvedValue({ ...saved, populate } as never);
}

describe('createReview', () => {
  it('links the review to the movie and the logged-in user', async () => {
    mockMovieExists(true, true);
    const create = mockCreate();

    const review = await createReview(movieId, userId, input);

    expect(create).toHaveBeenCalledWith({ ...input, movie: movieId, user: userId });
    expect(review).toMatchObject({
      id: reviewId,
      movieId,
      user: { id: userId, username: 'dana' },
      ...input,
    });
  });

  it('gives 404 and saves nothing when the movie does not exist', async () => {
    mockMovieExists(false);
    const create = mockCreate();

    await expect(createReview(movieId, userId, input)).rejects.toMatchObject(movieNotFound);
    expect(create).not.toHaveBeenCalled();
  });

  it('deletes the new review and gives 404 when the movie is gone after saving', async () => {
    mockMovieExists(true, false);
    mockCreate();
    const deleteOne = jest.spyOn(Review, 'deleteOne').mockResolvedValue({} as never);

    await expect(createReview(movieId, userId, input)).rejects.toMatchObject(movieNotFound);
    expect(deleteOne).toHaveBeenCalledWith({ _id: new Types.ObjectId(reviewId) });
  });

  it('passes on the error when that cleanup fails', async () => {
    const error = new Error('connection lost');
    mockMovieExists(true, false);
    mockCreate();
    jest.spyOn(Review, 'deleteOne').mockRejectedValue(error);

    await expect(createReview(movieId, userId, input)).rejects.toBe(error);
  });

  it('turns a second review by the same user into 409 REVIEW_EXISTS', async () => {
    mockMovieExists(true);
    jest
      .spyOn(Review, 'create')
      .mockRejectedValue(
        new mongo.MongoServerError({ code: 11000, keyPattern: { movie: 1, user: 1 } }),
      );

    await expect(createReview(movieId, userId, input)).rejects.toMatchObject({
      status: 409,
      code: 'REVIEW_EXISTS',
    });
  });

  it('passes on any other error', async () => {
    const error = new Error('connection lost');
    mockMovieExists(true);
    jest.spyOn(Review, 'create').mockRejectedValue(error);

    await expect(createReview(movieId, userId, input)).rejects.toBe(error);
  });
});

describe('listReviews', () => {
  it('gives 404 when the movie does not exist', async () => {
    mockMovieExists(false);
    const find = jest.spyOn(Review, 'find');

    await expect(listReviews(movieId, { page: 1, limit: 10 })).rejects.toMatchObject(movieNotFound);
    expect(find).not.toHaveBeenCalled();
  });
});
