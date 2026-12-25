import type { RequestHandler } from 'express';
import { unauthorized, verifyToken } from '../utils/jwt';

/** Requires `Authorization: Bearer <token>` and sets `req.user`. */
export const authenticate: RequestHandler = (req, _res, next) => {
  const token = /^Bearer (\S+)$/i.exec(req.headers.authorization ?? '')?.[1];
  if (!token) {
    next(unauthorized());
    return;
  }

  try {
    req.user = verifyToken(token);
  } catch (error) {
    next(error);
    return;
  }
  next();
};
