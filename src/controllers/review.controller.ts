import type { Request, Response } from 'express';
import * as reviewService from '../services/review.service';
import type { Pagination } from '../validators/common.validator';
import type { CreateReviewInput } from '../validators/review.validator';

interface MovieIdParams {
  movieId: string;
}

export async function createReview(req: Request, res: Response): Promise<void> {
  const { params, body } = res.locals.validated as {
    params: MovieIdParams;
    body: CreateReviewInput;
  };
  const review = await reviewService.createReview(params.movieId, req.user!.id, body);
  res.status(201).json({ data: review });
}

export async function listReviews(_req: Request, res: Response): Promise<void> {
  const { params, query } = res.locals.validated as { params: MovieIdParams; query: Pagination };
  res.json(await reviewService.listReviews(params.movieId, query));
}
