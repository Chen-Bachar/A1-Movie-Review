import { z } from 'zod';
import { GENRES } from '../constants/genres';
import { MIN_RELEASE_YEAR, maxReleaseYear } from '../constants/releaseYear';

// No defaults here, because updates share these fields and must leave unsent ones unchanged.
const movieFields = {
  title: z.string().trim().min(1).max(200),
  releaseYear: z
    .number()
    .int()
    .min(MIN_RELEASE_YEAR)
    .refine((year) => year <= maxReleaseYear(), 'Must not be after the current year'),
  genre: z
    .array(z.enum(GENRES))
    .min(1)
    .max(5)
    .refine((genres) => new Set(genres).size === genres.length, 'Must not repeat a genre'),
  director: z.string().trim().min(1).max(100),
  cast: z.array(z.string().trim().min(1).max(100)).max(50),
  description: z.string().trim().max(2000),
};

export const createMovieSchema = z.strictObject({
  ...movieFields,
  cast: movieFields.cast.default([]),
  description: movieFields.description.default(''),
});

export const updateMovieSchema = z
  .strictObject(movieFields)
  .partial()
  .refine((changes) => Object.keys(changes).length > 0, 'Send at least one field to update');

export type CreateMovieInput = z.infer<typeof createMovieSchema>;
export type UpdateMovieInput = z.infer<typeof updateMovieSchema>;
