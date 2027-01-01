import type { RequestHandler } from 'express';
import { User } from '../models/user.model';
import { unauthorized, verifyToken } from '../utils/jwt';

/** Requires `Authorization: Bearer <token>` of an existing user, and sets `req.user`. */
export const authenticate: RequestHandler = async (req, _res, next) => {
  const token = /^Bearer (\S+)$/i.exec(req.headers.authorization ?? '')?.[1];
  if (!token) {
    next(unauthorized());
    return;
  }

  try {
    const user = verifyToken(token);
    // A token stays valid after its user is gone, so the account is checked too.
    if (!(await User.exists({ _id: user.id }))) throw unauthorized();
    req.user = user;
  } catch (error) {
    next(error);
    return;
  }
  next();
};
