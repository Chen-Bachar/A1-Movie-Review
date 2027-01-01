import mongoose, { Schema, type HydratedDocument, type Types } from 'mongoose';
import { GENRES, type Genre } from '../constants/genres';
import { MIN_RELEASE_YEAR, maxReleaseYear } from '../constants/releaseYear';

export interface MovieFields {
  title: string;
  releaseYear: number;
  genre: Genre[];
  director: string;
  cast: string[];
  description: string;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type MovieDocument = HydratedDocument<MovieFields>;

// Ratings are not stored here. They are calculated from the reviews on each read.
const movieSchema = new Schema<MovieFields>(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    releaseYear: {
      type: Number,
      required: true,
      min: MIN_RELEASE_YEAR,
      validate: {
        validator: (year: number) => Number.isInteger(year) && year <= maxReleaseYear(),
        message: 'releaseYear must be a whole number, not after the current year',
      },
    },
    genre: {
      type: [{ type: String, enum: GENRES }],
      validate: {
        validator: (genres: Genre[]) =>
          genres.length >= 1 && genres.length <= 5 && new Set(genres).size === genres.length,
        message: 'genre must have 1 to 5 different values',
      },
    },
    director: { type: String, required: true, trim: true, maxlength: 100 },
    cast: {
      type: [{ type: String, required: true, trim: true, maxlength: 100 }],
      validate: {
        validator: (cast: string[]) => cast.length <= 50,
        message: 'cast must have at most 50 names',
      },
    },
    description: { type: String, trim: true, maxlength: 2000, default: '' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  },
  { timestamps: true },
);

// Strength 2 ignores letter case, so "Dune" and "DUNE" are the same movie.
movieSchema.index(
  { title: 1, releaseYear: 1, director: 1 },
  { unique: true, collation: { locale: 'en', strength: 2 } },
);

export const Movie = mongoose.model('Movie', movieSchema);
