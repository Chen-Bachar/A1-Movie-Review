import { Router } from 'express';
import * as reviewController from '../controllers/review.controller';
import { authenticate } from '../middleware/authenticate';
import { validate } from '../middleware/validate';
import { movieIdParamsSchema, paginationSchema } from '../validators/common.validator';
import { createReviewSchema } from '../validators/review.validator';

// Mounted at /api/v1, because review paths start with /movies/:movieId/reviews or /reviews.
export const reviewRouter = Router();

/**
 * @openapi
 * /movies/{movieId}/reviews:
 *   get:
 *     tags: [Reviews]
 *     summary: List the reviews of a movie
 *     description: Newest first.
 *     parameters:
 *       - $ref: '#/components/parameters/MovieId'
 *       - $ref: '#/components/parameters/Page'
 *       - $ref: '#/components/parameters/Limit'
 *     responses:
 *       200:
 *         description: One page of reviews, empty if there are none
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [data, meta]
 *               properties:
 *                 data:
 *                   type: array
 *                   items: { $ref: '#/components/schemas/Review' }
 *                 meta: { $ref: '#/components/schemas/PaginationMeta' }
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       404: { $ref: '#/components/responses/NotFound' }
 *       500: { $ref: '#/components/responses/InternalError' }
 */
reviewRouter.get(
  '/movies/:movieId/reviews',
  validate({ params: movieIdParamsSchema, query: paginationSchema }),
  reviewController.listReviews,
);

/**
 * @openapi
 * /movies/{movieId}/reviews:
 *   post:
 *     tags: [Reviews]
 *     summary: Review a movie
 *     description: Each user can review a movie once.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - $ref: '#/components/parameters/MovieId'
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/CreateReviewRequest' }
 *     responses:
 *       201:
 *         description: The new review
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [data]
 *               properties:
 *                 data: { $ref: '#/components/schemas/Review' }
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       404: { $ref: '#/components/responses/NotFound' }
 *       409: { $ref: '#/components/responses/Conflict' }
 *       500: { $ref: '#/components/responses/InternalError' }
 */
reviewRouter.post(
  '/movies/:movieId/reviews',
  authenticate,
  validate({ params: movieIdParamsSchema, body: createReviewSchema }),
  reviewController.createReview,
);
