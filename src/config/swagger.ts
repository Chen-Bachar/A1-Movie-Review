import path from 'node:path';
import swaggerJsdoc from 'swagger-jsdoc';
import { GENRES } from '../constants/genres';
import { MIN_RELEASE_YEAR } from '../constants/releaseYear';
import { ROLES } from '../constants/roles';

// The glob library treats backslashes as escapes, so Windows paths need forward slashes.
const routesFolder = path.join(__dirname, '../routes').replaceAll('\\', '/');

const USER_ID = '676c0a1f2b3c4d5e6f708091';
const MOVIE_ID = '676c0b2f2b3c4d5e6f708092';
const REVIEW_ID = '676c0c3f2b3c4d5e6f708093';

const idPattern = '^[0-9a-fA-F]{24}$';
const dateTime = { type: 'string', format: 'date-time', example: '2026-12-25T10:00:00.000Z' };

const username = {
  type: 'string',
  minLength: 3,
  maxLength: 30,
  pattern: '^[A-Za-z0-9_]+$',
  example: 'dana',
};
const email = { type: 'string', format: 'email', maxLength: 254, example: 'dana@example.com' };

const newPassword = {
  type: 'string',
  format: 'password',
  minLength: 8,
  description: 'At most 72 bytes',
  example: 'correct-horse',
};

const movieFields = {
  title: { type: 'string', minLength: 1, maxLength: 200, example: 'Arrival' },
  releaseYear: {
    type: 'integer',
    minimum: MIN_RELEASE_YEAR,
    description: 'Not after the current year',
    example: 2016,
  },
  genre: {
    type: 'array',
    minItems: 1,
    maxItems: 5,
    uniqueItems: true,
    items: { type: 'string', enum: GENRES },
    example: ['Drama', 'Sci-Fi'],
  },
  director: { type: 'string', minLength: 1, maxLength: 100, example: 'Denis Villeneuve' },
  cast: {
    type: 'array',
    maxItems: 50,
    items: { type: 'string', minLength: 1, maxLength: 100 },
    example: ['Amy Adams', 'Jeremy Renner'],
  },
  description: {
    type: 'string',
    maxLength: 2000,
    example: 'A linguist works to communicate with alien visitors.',
  },
};

const reviewFields = {
  rating: { type: 'integer', minimum: 1, maximum: 5, example: 5 },
  content: {
    type: 'string',
    minLength: 1,
    maxLength: 2000,
    example: 'Thoughtful and beautifully shot.',
  },
};

function id(example: string) {
  return { type: 'string', pattern: idPattern, example };
}

/** An object whose fields are all required, as in every response. */
function response(properties: Record<string, object>) {
  return { type: 'object', required: Object.keys(properties), properties };
}

function request(properties: Record<string, object>, required: string[]) {
  return { type: 'object', additionalProperties: false, required, properties };
}

/** A request where every field is optional, but at least one must be sent. */
function partialRequest(properties: Record<string, object>) {
  return { type: 'object', additionalProperties: false, minProperties: 1, properties };
}

function errorResponse(description: string) {
  return {
    description,
    content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
  };
}

function idParameter(name: string, example: string) {
  return { name, in: 'path', required: true, schema: id(example) };
}

export const openApiDocument = swaggerJsdoc({
  definition: {
    openapi: '3.0.3',
    info: {
      title: 'Movie Database & Reviews API',
      version: '1.0.0',
      description: 'Browse movies, and add and review them with an account.',
    },
    servers: [{ url: '/api/v1' }],
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      },
      parameters: {
        MovieId: idParameter('movieId', MOVIE_ID),
        ReviewId: idParameter('reviewId', REVIEW_ID),
        Page: {
          name: 'page',
          in: 'query',
          schema: { type: 'integer', minimum: 1, default: 1 },
        },
        Limit: {
          name: 'limit',
          in: 'query',
          description: 'Items per page',
          schema: { type: 'integer', minimum: 1, maximum: 100, default: 10 },
        },
      },
      responses: {
        BadRequest: errorResponse('The path, query or body is invalid'),
        Unauthorized: errorResponse('The login token is missing, invalid or expired'),
        Forbidden: errorResponse('The logged-in user may not do this'),
        NotFound: errorResponse('The resource does not exist'),
        Conflict: errorResponse('The request conflicts with existing data'),
        InternalError: errorResponse('Something went wrong on the server'),
      },
      schemas: {
        Error: {
          type: 'object',
          required: ['error'],
          properties: {
            error: {
              type: 'object',
              required: ['code', 'message'],
              properties: {
                code: { type: 'string', example: 'VALIDATION_ERROR' },
                message: { type: 'string', example: 'Request validation failed' },
                details: {
                  type: 'array',
                  description: 'Only present for VALIDATION_ERROR',
                  items: {
                    type: 'object',
                    required: ['field', 'message'],
                    properties: {
                      field: { type: 'string', example: 'rating' },
                      message: {
                        type: 'string',
                        example: 'Rating must be a whole number from 1 to 5',
                      },
                    },
                  },
                },
              },
            },
          },
        },
        PaginationMeta: {
          type: 'object',
          required: ['page', 'limit', 'total', 'totalPages'],
          properties: {
            page: { type: 'integer', example: 1 },
            limit: { type: 'integer', example: 10 },
            total: {
              type: 'integer',
              description: 'All matching records, after filters and before pagination',
              example: 42,
            },
            totalPages: { type: 'integer', example: 5 },
          },
        },
        UserSummary: response({ id: id(USER_ID), username }),
        User: response({
          id: id(USER_ID),
          username,
          email,
          role: { type: 'string', enum: ROLES, example: 'user' },
          createdAt: dateTime,
        }),
        Movie: response({
          id: id(MOVIE_ID),
          ...movieFields,
          createdBy: { $ref: '#/components/schemas/UserSummary' },
          averageRating: {
            type: 'number',
            nullable: true,
            minimum: 1,
            maximum: 5,
            description: 'Rounded to one decimal. Null when the movie has no reviews',
            example: 4.3,
          },
          reviewCount: { type: 'integer', minimum: 0, example: 3 },
          createdAt: dateTime,
          updatedAt: dateTime,
        }),
        Review: response({
          id: id(REVIEW_ID),
          movieId: id(MOVIE_ID),
          user: { $ref: '#/components/schemas/UserSummary' },
          ...reviewFields,
          createdAt: dateTime,
          updatedAt: dateTime,
        }),
        RegisterRequest: request(
          {
            username,
            email,
            password: newPassword,
          },
          ['username', 'email', 'password'],
        ),
        LoginRequest: request(
          {
            email,
            password: { type: 'string', format: 'password', example: 'correct-horse' },
          },
          ['email', 'password'],
        ),
        UpdateAccountRequest: partialRequest({
          username,
          email,
          password: { ...newPassword, example: 'new-correct-horse' },
          currentPassword: {
            type: 'string',
            format: 'password',
            description: 'Required with password, and only allowed with it',
            example: 'correct-horse',
          },
        }),
        CreateMovieRequest: request(movieFields, ['title', 'releaseYear', 'genre', 'director']),
        UpdateMovieRequest: partialRequest(movieFields),
        CreateReviewRequest: request(reviewFields, ['rating', 'content']),
        UpdateReviewRequest: partialRequest(reviewFields),
      },
    },
  },
  // `.ts` when running from source, `.js` after building.
  apis: [`${routesFolder}/*.routes.{ts,js}`],
});
