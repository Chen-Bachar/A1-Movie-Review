import type { Request, Response } from 'express';
import * as reviewService from '../services/review.service';
import type { Pagination } from '../validators/common.validator';
import type { CreateReviewInput, UpdateReviewInput } from '../validators/review.validator';

interface MovieIdParams {
  movieId: string;
}

interface ReviewIdParams {
  reviewId: string;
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

export async function updateReview(req: Request, res: Response): Promise<void> {
  const { params, body } = res.locals.validated as {
    params: ReviewIdParams;
    body: UpdateReviewInput;
  };
  res.json({ data: await reviewService.updateReview(params.reviewId, body, req.user!) });
}

export async function deleteReview(req: Request, res: Response): Promise<void> {
  const { params } = res.locals.validated as { params: ReviewIdParams };
  await reviewService.deleteReview(params.reviewId, req.user!);
  res.status(204).end();
}
