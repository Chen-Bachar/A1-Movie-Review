import mongoose, { Schema, type HydratedDocument, type Types } from 'mongoose';

export interface ReviewFields {
  movie: Types.ObjectId;
  user: Types.ObjectId;
  rating: number;
  content: string;
  createdAt: Date;
  updatedAt: Date;
}

export type ReviewDocument = HydratedDocument<ReviewFields>;

const reviewSchema = new Schema<ReviewFields>(
  {
    movie: { type: Schema.Types.ObjectId, ref: 'Movie', required: true, immutable: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
      validate: { validator: Number.isInteger, message: 'rating must be a whole number' },
    },
    content: { type: String, required: true, trim: true, maxlength: 2000 },
  },
  { timestamps: true },
);

// One review per user and movie. Starting with `movie` also makes listing a movie's reviews fast.
reviewSchema.index({ movie: 1, user: 1 }, { unique: true });

export const Review = mongoose.model('Review', reviewSchema);
