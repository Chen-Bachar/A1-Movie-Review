import { Router } from 'express';
import * as reviewController from '../controllers/review.controller';
import { authenticate } from '../middleware/authenticate';
import { validate } from '../middleware/validate';
import {
  emptyQuerySchema,
  movieIdParamsSchema,
  paginationSchema,
  reviewIdParamsSchema,
} from '../validators/common.validator';
import { createReviewSchema, updateReviewSchema } from '../validators/review.validator';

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
  validate({ params: movieIdParamsSchema, body: createReviewSchema, query: emptyQuerySchema }),
  reviewController.createReview,
);

/**
 * @openapi
 * /reviews/{reviewId}:
 *   patch:
 *     tags: [Reviews]
 *     summary: Update your own review
 *     description: Only the author can do this, not even an admin. Send only the fields to change.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - $ref: '#/components/parameters/ReviewId'
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/UpdateReviewRequest' }
 *     responses:
 *       200:
 *         description: The updated review
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [data]
 *               properties:
 *                 data: { $ref: '#/components/schemas/Review' }
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       404: { $ref: '#/components/responses/NotFound' }
 *       500: { $ref: '#/components/responses/InternalError' }
 */
reviewRouter.patch(
  '/reviews/:reviewId',
  authenticate,
  validate({ params: reviewIdParamsSchema, body: updateReviewSchema, query: emptyQuerySchema }),
  reviewController.updateReview,
);

/**
 * @openapi
 * /reviews/{reviewId}:
 *   delete:
 *     tags: [Reviews]
 *     summary: Delete a review
 *     description: The author or an admin can do this. It cannot be undone.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - $ref: '#/components/parameters/ReviewId'
 *     responses:
 *       204:
 *         description: Deleted, with no body
 *       400: { $ref: '#/components/responses/BadRequest' }
 *       401: { $ref: '#/components/responses/Unauthorized' }
 *       403: { $ref: '#/components/responses/Forbidden' }
 *       404: { $ref: '#/components/responses/NotFound' }
 *       500: { $ref: '#/components/responses/InternalError' }
 */
reviewRouter.delete(
  '/reviews/:reviewId',
  authenticate,
  validate({ params: reviewIdParamsSchema, query: emptyQuerySchema }),
  reviewController.deleteReview,
);
