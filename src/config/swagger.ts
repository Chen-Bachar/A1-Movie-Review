import path from 'node:path';
import swaggerJsdoc from 'swagger-jsdoc';

// The glob library treats backslashes as escapes, so Windows paths need forward slashes.
const routesFolder = path.join(__dirname, '../routes').replaceAll('\\', '/');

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
      },
    },
  },
  // `.ts` when running from source, `.js` after building.
  apis: [`${routesFolder}/*.routes.{ts,js}`],
});
