import { Types } from 'mongoose';
import { toMovieResponse, toReviewResponse, toUserResponse } from '../../src/utils/serializers';

const createdAt = new Date('2026-12-25T10:00:00.000Z');
const updatedAt = new Date('2026-12-25T11:00:00.000Z');
const user = {
  _id: new Types.ObjectId(),
  username: 'dana',
  email: 'dana@example.com',
  passwordHash: 'secret-hash',
  role: 'user' as const,
  createdAt,
  updatedAt,
  __v: 0,
};
const summary = { id: user._id.toString(), username: 'dana' };

describe('serializers', () => {
  it('shows a user without the password hash', () => {
    expect(toUserResponse(user)).toStrictEqual({
      ...summary,
      email: 'dana@example.com',
      role: 'user',
      createdAt,
    });
  });

  it('shows a movie with its ratings, and only the id and username of its creator', () => {
    const fields = {
      title: 'Arrival',
      releaseYear: 2016,
      genre: ['Drama' as const],
      director: 'Denis Villeneuve',
      cast: ['Amy Adams'],
      description: '',
      averageRating: null,
      reviewCount: 0,
      createdAt,
      updatedAt,
    };
    const _id = new Types.ObjectId();

    expect(toMovieResponse({ ...fields, _id, createdBy: user, __v: 0 } as never)).toStrictEqual({
      id: _id.toString(),
      ...fields,
      createdBy: summary,
    });
  });

  it('shows a review with its movie id, and only the id and username of its author', () => {
    const fields = { rating: 5, content: 'Great', createdAt, updatedAt };
    const _id = new Types.ObjectId();
    const movie = new Types.ObjectId();

    expect(toReviewResponse({ ...fields, _id, movie, user, __v: 0 } as never)).toStrictEqual({
      id: _id.toString(),
      movieId: movie.toString(),
      user: summary,
      ...fields,
    });
  });
});
