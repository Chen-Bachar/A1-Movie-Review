import jwt, { type SignOptions } from 'jsonwebtoken';
import { z } from 'zod';
import { getEnv } from '../config/env';
import { ROLES, type Role } from '../constants/roles';
import { AppError } from './AppError';

const ALGORITHM = 'HS256';

export interface AuthUser {
  id: string;
  role: Role;
}

const payloadSchema = z.object({
  sub: z.string().regex(/^[0-9a-f]{24}$/i),
  role: z.enum(ROLES),
});

export function signToken({ id, role }: AuthUser): string {
  const { JWT_SECRET, JWT_EXPIRES_IN } = getEnv();
  return jwt.sign({ role }, JWT_SECRET, {
    subject: id,
    algorithm: ALGORITHM,
    expiresIn: JWT_EXPIRES_IN as SignOptions['expiresIn'],
  });
}

/** Throws a 401 error if the token is expired, changed or not ours. */
export function verifyToken(token: string): AuthUser {
  const payload = payloadSchema.safeParse(decode(token));
  if (!payload.success) throw unauthorized();
  return { id: payload.data.sub, role: payload.data.role };
}

export function unauthorized(): AppError {
  return new AppError(401, 'UNAUTHORIZED', 'A valid login token is required');
}

function decode(token: string): unknown {
  const { JWT_SECRET } = getEnv();
  try {
    return jwt.verify(token, JWT_SECRET, { algorithms: [ALGORITHM] });
  } catch {
    throw unauthorized();
  }
}
