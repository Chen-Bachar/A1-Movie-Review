import { Router } from 'express';
import { createMovie, getMovie, updateMovie } from '../controllers/movie.controller';
import { authenticate } from '../middleware/authenticate';
import { validate } from '../middleware/validate';
import { movieIdParamsSchema } from '../validators/common.validator';
import { createMovieSchema, updateMovieSchema } from '../validators/movie.validator';

// Mounted at /api/v1/movies.
export const movieRouter = Router();

/**
 * @openapi
 * /movies:
 *   post:
 *     summary: Add a movie
 *     description: The logged-in user becomes the movie's creator.
 *     tags: [Movies]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateMovieRequest'
 *           example:
 *             title: Arrival
 *             releaseYear: 2016
 *             genre: [Drama, Sci-Fi]
 *             director: Denis Villeneuve
 *             cast: [Amy Adams, Jeremy Renner]
 *             description: A linguist works to communicate with alien visitors.
 *     responses:
 *       201:
 *         description: The new movie, with no reviews yet
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [data]
 *               properties:
 *                 data:
 *                   $ref: '#/components/schemas/Movie'
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       409:
 *         $ref: '#/components/responses/Conflict'
 *       500:
 *         $ref: '#/components/responses/InternalError'
 */
movieRouter.post('/', authenticate, validate({ body: createMovieSchema }), createMovie);

/**
 * @openapi
 * /movies/{movieId}:
 *   get:
 *     summary: Get one movie
 *     description: Includes the movie's review count and average rating.
 *     tags: [Movies]
 *     parameters:
 *       - $ref: '#/components/parameters/MovieId'
 *     responses:
 *       200:
 *         description: The movie
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [data]
 *               properties:
 *                 data:
 *                   $ref: '#/components/schemas/Movie'
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 *       500:
 *         $ref: '#/components/responses/InternalError'
 */
movieRouter.get('/:movieId', validate({ params: movieIdParamsSchema }), getMovie);

/**
 * @openapi
 * /movies/{movieId}:
 *   patch:
 *     summary: Update a movie
 *     description: >-
 *       Only the movie's creator or an admin. Fields that are not sent stay unchanged,
 *       and lists are replaced, not merged.
 *     tags: [Movies]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - $ref: '#/components/parameters/MovieId'
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UpdateMovieRequest'
 *           example:
 *             description: Updated description.
 *     responses:
 *       200:
 *         description: The updated movie, with its current rating values
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [data]
 *               properties:
 *                 data:
 *                   $ref: '#/components/schemas/Movie'
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 *       409:
 *         $ref: '#/components/responses/Conflict'
 *       500:
 *         $ref: '#/components/responses/InternalError'
 */
movieRouter.patch(
  '/:movieId',
  authenticate,
  validate({ params: movieIdParamsSchema, body: updateMovieSchema }),
  updateMovie,
);
