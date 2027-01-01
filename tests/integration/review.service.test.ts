import { Movie } from '../../src/models/movie.model';
import { Review } from '../../src/models/review.model';
import {
  createReview,
  deleteReview,
  listReviews,
  updateReview,
} from '../../src/services/review.service';
import * as builders from '../helpers/builders';
import { clearTestDatabase, startTestDatabase, stopTestDatabase } from '../helpers/database';

const input = { rating: 5, content: 'Thoughtful and beautifully shot.' };

beforeAll(startTestDatabase);
afterEach(clearTestDatabase);
afterAll(stopTestDatabase);

describe('createReview', () => {
  it('saves the review', async () => {
    const movie = await builders.createMovie();
    const user = await builders.createUser();

    const review = await createReview(movie.id, user.id, input);

    expect(review).toMatchObject({ ...input, user: { id: user.id, username: user.username } });
    expect(await Review.findById(review.id).lean()).toMatchObject({
      ...input,
      movie: movie._id,
      user: user._id,
    });
  });

  it('lets a user review several movies, and a movie have several reviews', async () => {
    const [first, second] = [await builders.createMovie(), await builders.createMovie()];
    const [dana, noa] = [await builders.createUser(), await builders.createUser()];

    await createReview(first.id, dana.id, input);
    await createReview(second.id, dana.id, input);
    await createReview(first.id, noa.id, input);

    expect(await Review.countDocuments()).toBe(3);
  });

  it('lets users review a movie they added', async () => {
    const user = await builders.createUser();
    const movie = await builders.createMovie({ createdBy: user._id });

    await expect(createReview(movie.id, user.id, input)).resolves.toMatchObject(input);
  });

  it('rejects a second review by the same user, and keeps the first', async () => {
    const movie = await builders.createMovie();
    const user = await builders.createUser();
    await createReview(movie.id, user.id, input);

    await expect(
      createReview(movie.id, user.id, { rating: 1, content: 'Changed my mind.' }),
    ).rejects.toMatchObject({ status: 409, code: 'REVIEW_EXISTS' });
    expect(await Review.find().lean()).toMatchObject([input]);
  });

  it('saves only one of two reviews that the same user sends at once', async () => {
    const movie = await builders.createMovie();
    const user = await builders.createUser();

    const results = await Promise.allSettled([
      createReview(movie.id, user.id, input),
      createReview(movie.id, user.id, input),
    ]);

    expect(results.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(await Review.countDocuments()).toBe(1);
  });

  it('lets a user review again after their review was deleted', async () => {
    const movie = await builders.createMovie();
    const user = await builders.createUser();
    const { id } = await createReview(movie.id, user.id, input);
    await Review.deleteOne({ _id: id });

    await expect(createReview(movie.id, user.id, input)).resolves.toMatchObject(input);
  });

  it('removes a review that is saved just after its movie is deleted', async () => {
    const movie = await builders.createMovie();
    const otherReview = await builders.createReview();
    const user = await builders.createUser();

    // Deletes the movie at the exact point between the first check and saving the review.
    const save = Review.create.bind(Review) as (review: object) => Promise<unknown>;
    const create = jest.spyOn(Review, 'create').mockImplementation((async (review: object) => {
      await Movie.deleteOne({ _id: movie._id });
      return save(review);
    }) as never);

    await expect(createReview(movie.id, user.id, input)).rejects.toMatchObject({
      status: 404,
      code: 'MOVIE_NOT_FOUND',
    });
    expect(create).toHaveBeenCalledTimes(1);
    expect((await Review.find()).map((review) => review.id)).toEqual([otherReview.id]);
  });
});

describe('listReviews', () => {
  it('returns only the reviews of this movie', async () => {
    const review = await builders.createReview();
    await builders.createReview();

    const result = await listReviews(review.movie.toString(), { page: 1, limit: 10 });

    expect(result.data.map(({ id }) => id)).toEqual([review.id]);
    expect(result.meta).toEqual({ page: 1, limit: 10, total: 1, totalPages: 1 });
  });

  it('returns an empty list for a movie with no reviews', async () => {
    const movie = await builders.createMovie();

    expect(await listReviews(movie.id, { page: 1, limit: 10 })).toEqual({
      data: [],
      meta: { page: 1, limit: 10, total: 0, totalPages: 0 },
    });
  });

  it('sorts newest first, with ties broken by id, and repeats nothing between pages', async () => {
    const movie = await builders.createMovie();
    const older = new Date('2026-01-01');
    const newer = new Date('2026-01-02');
    const reviews = [];
    for (const createdAt of [older, newer, older, newer, older]) {
      reviews.push(await builders.createReview({ movie: movie._id, createdAt }));
    }
    const ids = reviews.map((review) => review.id);

    const pages = [];
    for (const page of [1, 2, 3, 4]) pages.push(await listReviews(movie.id, { page, limit: 2 }));

    expect(pages.map(({ data }) => data.map(({ id }) => id))).toEqual([
      [ids[3], ids[1]],
      [ids[4], ids[2]],
      [ids[0]],
      [],
    ]);
    for (const { meta } of pages) expect(meta).toMatchObject({ total: 5, totalPages: 3 });
  });
});

describe('updateReview', () => {
  it('changes only the fields sent, and leaves other reviews alone', async () => {
    const review = await builders.createReview({ rating: 2, content: 'Too slow.' });
    const other = await builders.createReview();
    const author = { id: review.user.toString(), role: 'user' } as const;

    expect(await updateReview(review.id, { rating: 4 }, author)).toMatchObject({
      rating: 4,
      content: 'Too slow.',
    });

    expect(await Review.findById(review.id).lean()).toEqual({
      ...review.toObject(),
      rating: 4,
      updatedAt: expect.any(Date) as Date,
    });
    expect(await Review.findById(other.id).lean()).toEqual(other.toObject());
  });

  it('gives 404 and does not recreate a review that is deleted during the update', async () => {
    const review = await builders.createReview();
    const author = { id: review.user.toString(), role: 'user' } as const;

    // Deletes the review at the exact point between the permission check and the update.
    jest.spyOn(Review, 'findById').mockImplementation((async () => {
      await Review.deleteOne({ _id: review._id });
      return review;
    }) as never);

    await expect(updateReview(review.id, { rating: 1 }, author)).rejects.toMatchObject({
      status: 404,
      code: 'REVIEW_NOT_FOUND',
    });
    expect(await Review.countDocuments()).toBe(0);
  });
});

describe('deleteReview', () => {
  it('deletes only this review', async () => {
    const review = await builders.createReview();
    const other = await builders.createReview({ movie: review.movie });

    await deleteReview(review.id, { id: review.user.toString(), role: 'user' });

    expect((await Review.find()).map(({ id }) => id)).toEqual([other.id]);
  });
});
