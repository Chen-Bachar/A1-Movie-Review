import { Router } from 'express';

// Mounted at /api/v1, because review paths start with /movies/:movieId/reviews or /reviews.
export const reviewRouter = Router();
