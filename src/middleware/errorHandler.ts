import type { ErrorRequestHandler } from 'express';
import { AppError } from '../utils/AppError';

/** The only place that formats error responses. Must be registered last. */
export const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  const appError = toAppError(error);
  if (appError.status >= 500) {
    console.error(error);
  }

  const { code, message, details } = appError;
  res.status(appError.status).json({ error: { code, message, ...(details && { details }) } });
};

function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (isBodyParserError(error)) {
    return new AppError(400, 'INVALID_BODY', 'Request body must be valid JSON of at most 100 KB');
  }
  // Express throws this for broken URL encoding, such as `/movies/%ZZ`.
  if (error instanceof URIError) {
    return new AppError(400, 'VALIDATION_ERROR', 'Request validation failed', [
      { field: 'path', message: 'URL is not correctly encoded' },
    ]);
  }
  return new AppError(500, 'INTERNAL_ERROR', 'Something went wrong');
}

/** `express.json()` marks its errors with a 4xx status and a type such as `entity.too.large`. */
function isBodyParserError(error: unknown): boolean {
  return (
    error instanceof Error &&
    'type' in error &&
    typeof error.type === 'string' &&
    'status' in error &&
    typeof error.status === 'number' &&
    error.status >= 400 &&
    error.status < 500
  );
}
