import { mongo, Types } from 'mongoose';
import { Movie } from '../../src/models/movie.model';
import { Review } from '../../src/models/review.model';
import {
  createReview,
  deleteReview,
  listReviews,
  updateReview,
} from '../../src/services/review.service';

const movieId = '676c0b2f2b3c4d5e6f708092';
const userId = '676c0a1f2b3c4d5e6f708091';
const reviewId = '676c0c3f2b3c4d5e6f708093';
const input = { rating: 5, content: 'Thoughtful and beautifully shot.' };

const author = { id: userId, role: 'user' } as const;
const otherUser = { id: '676c0a1f2b3c4d5e6f708099', role: 'user' } as const;
const admin = { id: '676c0a1f2b3c4d5e6f70809a', role: 'admin' } as const;

const reviewNotFound = { status: 404, code: 'REVIEW_NOT_FOUND' };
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

function mockStoredReview(review: unknown = { user: new Types.ObjectId(userId) }) {
  jest.spyOn(Review, 'findById').mockResolvedValue(review);
}

describe('updateReview', () => {
  const changes = { rating: 4 };

  /** Replaces `Review.findByIdAndUpdate(...).populate(...)`. */
  function mockUpdate(found = true) {
    const updated = {
      _id: new Types.ObjectId(reviewId),
      movie: new Types.ObjectId(movieId),
      user: { _id: new Types.ObjectId(userId), username: 'dana' },
      ...input,
      ...changes,
    };
    const populate = jest.fn().mockResolvedValue(found ? updated : null);
    return jest.spyOn(Review, 'findByIdAndUpdate').mockReturnValue({ populate } as never);
  }

  it('lets the author update, and returns the updated review', async () => {
    mockStoredReview();
    const update = mockUpdate();

    const review = await updateReview(reviewId, changes, author);

    expect(update.mock.calls[0]?.slice(0, 2)).toEqual([reviewId, changes]);
    expect(review).toMatchObject({ id: reviewId, ...input, ...changes });
  });

  it.each([
    ['another user', otherUser],
    ['an admin', admin],
  ])('gives 403 to %s, and changes nothing', async (_who, user) => {
    mockStoredReview();
    const update = mockUpdate();

    await expect(updateReview(reviewId, changes, user)).rejects.toMatchObject({
      status: 403,
      code: 'FORBIDDEN',
    });
    expect(update).not.toHaveBeenCalled();
  });

  it('gives 404 for a missing review', async () => {
    mockStoredReview(null);

    await expect(updateReview(reviewId, changes, author)).rejects.toMatchObject(reviewNotFound);
  });

  it('gives 404 when the review is deleted after the first check', async () => {
    mockStoredReview();
    mockUpdate(false);

    await expect(updateReview(reviewId, changes, author)).rejects.toMatchObject(reviewNotFound);
  });
});

describe('deleteReview', () => {
  function mockDelete(deletedCount = 1) {
    return jest.spyOn(Review, 'deleteOne').mockResolvedValue({ acknowledged: true, deletedCount });
  }

  it.each([
    ['the author', author],
    ['an admin', admin],
  ])('lets %s delete', async (_who, user) => {
    mockStoredReview();
    const remove = mockDelete();

    await deleteReview(reviewId, user);

    expect(remove).toHaveBeenCalledWith({ _id: reviewId });
  });

  it('gives 403 to another user, and deletes nothing', async () => {
    mockStoredReview();
    const remove = mockDelete();

    await expect(deleteReview(reviewId, otherUser)).rejects.toMatchObject({
      status: 403,
      code: 'FORBIDDEN',
    });
    expect(remove).not.toHaveBeenCalled();
  });

  it('gives 404 for a missing review', async () => {
    mockStoredReview(null);

    await expect(deleteReview(reviewId, admin)).rejects.toMatchObject(reviewNotFound);
  });

  it('gives 404 when another request deleted the review first', async () => {
    mockStoredReview();
    mockDelete(0);

    await expect(deleteReview(reviewId, author)).rejects.toMatchObject(reviewNotFound);
  });
});
