import { z } from 'zod';

const objectIdSchema = z
  .string()
  .regex(/^[0-9a-f]{24}$/i, 'Must be an id of 24 hexadecimal characters');

export const movieIdParamsSchema = z.strictObject({ movieId: objectIdSchema });
export const reviewIdParamsSchema = z.strictObject({ reviewId: objectIdSchema });

/** For endpoints without query parameters, so any that is sent gets a 400. */
export const emptyQuerySchema = z.strictObject({});

/** A whole number in a query string, where every value arrives as text. */
export function queryInteger(min: number, max = Number.MAX_SAFE_INTEGER) {
  return z
    .string()
    .regex(/^\d+$/, 'Must be a whole number')
    .transform(Number)
    .pipe(z.number().min(min).max(max));
}

/** Add filters to it with `paginationSchema.extend({ ... })`. */
export const paginationSchema = z.strictObject({
  page: queryInteger(1).default(1),
  limit: queryInteger(1, 100).default(10),
});

export type Pagination = z.infer<typeof paginationSchema>;
