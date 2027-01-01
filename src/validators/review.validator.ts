import { z } from 'zod';

const RATING_RULE = 'Rating must be a whole number from 1 to 5';

const reviewFields = {
  rating: z.number(RATING_RULE).int(RATING_RULE).min(1, RATING_RULE).max(5, RATING_RULE),
  content: z
    .string()
    .trim()
    .min(1, 'Content must not be empty')
    .max(2000, 'Content must have at most 2000 characters'),
};

export const createReviewSchema = z.strictObject(reviewFields);

export type CreateReviewInput = z.infer<typeof createReviewSchema>;
