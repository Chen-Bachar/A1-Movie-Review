import type { RequestHandler } from 'express';
import type { ZodError, ZodType } from 'zod';
import { AppError, type ErrorDetail } from '../utils/AppError';

type RequestPart = 'params' | 'query' | 'body';

const REQUEST_PARTS: RequestPart[] = ['params', 'query', 'body'];

/**
 * Checks parts of the request and stores the converted values in
 * `res.locals.validated`, because Express 5 does not allow replacing `req.query`.
 */
export function validate(schemas: Partial<Record<RequestPart, ZodType>>): RequestHandler {
  return (req, res, next) => {
    const validated: Partial<Record<RequestPart, unknown>> = {};
    const details: ErrorDetail[] = [];

    for (const part of REQUEST_PARTS) {
      const schema = schemas[part];
      if (!schema) continue;

      const result = schema.safeParse(req[part]);
      if (result.success) {
        validated[part] = result.data;
      } else {
        details.push(...toDetails(result.error, part));
      }
    }

    if (details.length > 0) {
      next(new AppError(400, 'VALIDATION_ERROR', 'Request validation failed', details));
      return;
    }

    res.locals.validated = validated;
    next();
  };
}

function toDetails(error: ZodError, part: RequestPart): ErrorDetail[] {
  return error.issues.flatMap((issue) => {
    // Zod reports all unknown fields as one issue. Clients need each one named.
    if (issue.code === 'unrecognized_keys') {
      return issue.keys.map((key) => ({
        field: [...issue.path, key].join('.'),
        message: 'Unknown field',
      }));
    }
    return [{ field: issue.path.join('.') || part, message: issue.message }];
  });
}
