import { mongo } from 'mongoose';

const DUPLICATE_KEY = 11000;

/** The fields of the unique index that was broken, or undefined for any other error. */
export function getDuplicateKeyFields(error: unknown): string[] | undefined {
  if (!(error instanceof mongo.MongoServerError) || error.code !== DUPLICATE_KEY) return undefined;
  return Object.keys(error.keyPattern as Record<string, unknown>);
}
