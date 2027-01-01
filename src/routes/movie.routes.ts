import { Router } from 'express';
import {
  createMovie,
  deleteMovie,
  getMovie,
  listMovies,
  updateMovie,
} from '../controllers/movie.controller';
import { authenticate } from '../middleware/authenticate';
import { validate } from '../middleware/validate';
import { emptyQuerySchema, movieIdParamsSchema } from '../validators/common.validator';
import {
  createMovieSchema,
  listMoviesQuerySchema,
  updateMovieSchema,
} from '../validators/movie.validator';

// Mounted at /api/v1/movies.
export const movieRouter = Router();

/**
 * @openapi
 * /movies:
 *   get:
 *     summary: Search and list movies
 *     description: All parameters are optional, and filters combine with AND.
 *     tags: [Movies]
 *     parameters:
 *       - name: title
 *         in: query
 *         description: Title contains this text, ignoring case
 *         schema: { type: string, minLength: 1, maxLength: 100 }
 *       - name: genre
 *         in: query
 *         description: Movie has this genre, spelled exactly as in the genre list
 *         schema: { type: string }
 *       - name: director
 *         in: query
 *         description: Director contains this text, ignoring case
 *         schema: { type: string, minLength: 1, maxLength: 100 }
 *       - name: cast
 *         in: query
 *         description: Any cast name contains this text, ignoring case
 *         schema: { type: string, minLength: 1, maxLength: 100 }
 *       - name: yearFrom
 *         in: query
 *         description: Released in or after this year
 *         schema: { type: integer, minimum: 0 }
 *       - name: yearTo
 *         in: query
 *         description: Released in or before this year, not before yearFrom
 *         schema: { type: integer, minimum: 0 }
 *       - name: minRating
 *         in: query
 *         description: Average rating is at least this. Excludes movies with no reviews
 *         schema: { type: number, minimum: 1, maximum: 5 }
 *       - name: sortBy
 *         in: query
 *         description: The field to sort by
 *         schema: { type: string, enum: [createdAt, title, releaseYear, averageRating, reviewCount], default: createdAt }
 *       - name: order
 *         in: query
 *         description: The sort direction
 *         schema: { type: string, enum: [asc, desc], default: desc }
 *       - $ref: '#/components/parameters/Page'
 *       - $ref: '#/components/parameters/Limit'
 *     responses:
 *       200:
 *         description: One page of the matching movies
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [data, meta]
 *               properties:
 *                 data:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Movie'
 *                 meta:
 *                   $ref: '#/components/schemas/PaginationMeta'
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       500:
 *         $ref: '#/components/responses/InternalError'
 */
movieRouter.get('/', validate({ query: listMoviesQuerySchema }), listMovies);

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
movieRouter.post(
  '/',
  authenticate,
  validate({ body: createMovieSchema, query: emptyQuerySchema }),
  createMovie,
);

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
movieRouter.get(
  '/:movieId',
  validate({ params: movieIdParamsSchema, query: emptyQuerySchema }),
  getMovie,
);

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
  validate({ params: movieIdParamsSchema, body: updateMovieSchema, query: emptyQuerySchema }),
  updateMovie,
);

/**
 * @openapi
 * /movies/{movieId}:
 *   delete:
 *     summary: Delete a movie and all of its reviews
 *     description: >-
 *       Only the movie's creator or an admin. Warning: this permanently deletes the movie
 *       and all of its reviews, including reviews written by other users. There is no undo.
 *     tags: [Movies]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - $ref: '#/components/parameters/MovieId'
 *     responses:
 *       204:
 *         description: The movie and its reviews were deleted
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       403:
 *         $ref: '#/components/responses/Forbidden'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 *       500:
 *         $ref: '#/components/responses/InternalError'
 */
movieRouter.delete(
  '/:movieId',
  authenticate,
  validate({ params: movieIdParamsSchema, query: emptyQuerySchema }),
  deleteMovie,
);
