import { User } from '../models/user.model';
import type { LoginInput, RegisterInput, UpdateAccountInput } from '../validators/auth.validator';
import { AppError } from '../utils/AppError';
import { getDuplicateKeyFields } from '../utils/duplicateKey';
import { signToken, unauthorized } from '../utils/jwt';
import { hashPassword, verifyPassword } from '../utils/password';
import { toUserResponse } from '../utils/serializers';

/** Creates an account. The role is never an input, so the model's default, `user`, applies. */
export async function register({ username, email, password }: RegisterInput) {
  const passwordHash = await hashPassword(password);
  try {
    return toUserResponse(await User.create({ username, email, passwordHash }));
  } catch (error) {
    throw toConflictError(error);
  }
}

export async function login({ email, password }: LoginInput) {
  const user = await User.findOne({ email }).select('+passwordHash');
  // One error for both cases, so the response does not reveal which emails have accounts.
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    throw invalidCredentials('Email or password is incorrect');
  }
  return { token: signToken({ id: user.id, role: user.role }), user: toUserResponse(user) };
}

export async function getCurrentUser(userId: string) {
  const user = await User.findById(userId);
  if (!user) throw unauthorized();
  return toUserResponse(user);
}

/** Updates only the fields that were sent. If any part is rejected, nothing is saved. */
export async function updateCurrentUser(
  userId: string,
  { password, currentPassword = '', ...changes }: UpdateAccountInput,
) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) throw unauthorized();

  if (password !== undefined) {
    // The validator requires both together. Without that check, '' would never match a hash.
    if (!(await verifyPassword(currentPassword, user.passwordHash))) {
      throw invalidCredentials('Current password is incorrect');
    }
    user.passwordHash = await hashPassword(password);
  }

  user.set(changes);
  try {
    return toUserResponse(await user.save());
  } catch (error) {
    throw toConflictError(error);
  }
}

function invalidCredentials(message: string): AppError {
  return new AppError(401, 'INVALID_CREDENTIALS', message);
}

/** Turns a broken unique index into a 409. Any other error is returned unchanged. */
function toConflictError(error: unknown): unknown {
  const fields = getDuplicateKeyFields(error);
  if (fields?.includes('username')) {
    return new AppError(409, 'USERNAME_TAKEN', 'This username is already in use');
  }
  if (fields?.includes('email')) {
    return new AppError(409, 'EMAIL_TAKEN', 'This email is already in use');
  }
  return error;
}
