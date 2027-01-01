import { Movie } from '../../src/models/movie.model';
import { Review } from '../../src/models/review.model';
import { deleteMovie } from '../../src/services/movie.service';
import { createReview } from '../../src/services/review.service';
import { createMovie, createReview as saveReview, createUser } from '../helpers/builders';
import { clearTestDatabase, startTestDatabase, stopTestDatabase } from '../helpers/database';

beforeAll(startTestDatabase);
afterEach(clearTestDatabase);
afterAll(stopTestDatabase);

describe('I-17: deleting a movie while several users are reviewing it', () => {
  // The requests really run in parallel, so their order changes between runs.
  // I-15 and I-16 cover the exact problem points with controlled timing.
  it('leaves no movie and no reviews of it', async () => {
    const creator = await createUser();
    const movie = await createMovie({ createdBy: creator._id });
    const otherReview = await saveReview();
    const reviewers = await Promise.all(Array.from({ length: 10 }, () => createUser()));
    const input = { rating: 4, content: 'Worth watching.' };

    const reviews = reviewers.map((user) => createReview(movie.id, user.id, input));
    const deletion = deleteMovie(movie.id, { id: creator.id, role: 'user' });
    const results = await Promise.allSettled(reviews);
    await deletion;

    // Each review is either saved before the deletion ends, or refused.
    for (const result of results) {
      if (result.status === 'rejected') {
        expect(result.reason).toMatchObject({ status: 404, code: 'MOVIE_NOT_FOUND' });
      }
    }
    expect(await Movie.exists({ _id: movie._id })).toBeNull();
    expect((await Review.find()).map((review) => review.id)).toEqual([otherReview.id]);
  });
});
