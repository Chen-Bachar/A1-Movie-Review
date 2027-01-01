import { z } from 'zod';

// bcrypt ignores everything after 72 bytes, so longer passwords are rejected.
const MAX_PASSWORD_BYTES = 72;

const usernameSchema = z
  .string()
  .trim()
  .min(3, 'Username must have at least 3 characters')
  .max(30, 'Username must have at most 30 characters')
  .regex(/^[A-Za-z0-9_]*$/, 'Username may contain only letters, digits and underscores');

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'Email must have at most 254 characters')
  .pipe(z.email('Must be a valid email address'));

// Not trimmed: a password is used exactly as sent.
const newPasswordSchema = z
  .string()
  .min(8, 'Password must have at least 8 characters')
  .refine(
    (password) => Buffer.byteLength(password, 'utf8') <= MAX_PASSWORD_BYTES,
    `Password must be at most ${MAX_PASSWORD_BYTES} bytes`,
  );

export const registerSchema = z.strictObject({
  username: usernameSchema,
  email: emailSchema,
  password: newPasswordSchema,
});

export const loginSchema = z.strictObject({
  email: emailSchema,
  password: z.string().min(1, 'Password is required'),
});

export const updateAccountSchema = z
  .strictObject({
    username: usernameSchema.optional(),
    email: emailSchema.optional(),
    password: newPasswordSchema.optional(),
    currentPassword: z.string().min(1, 'Current password is required').optional(),
  })
  .refine((body) => Object.keys(body).length > 0, 'At least one field is required')
  .refine((body) => body.password === undefined || body.currentPassword !== undefined, {
    path: ['currentPassword'],
    message: 'The current password is required to change the password',
  })
  .refine((body) => body.currentPassword === undefined || body.password !== undefined, {
    path: ['password'],
    message: 'A new password is required when the current password is sent',
  });

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type UpdateAccountInput = z.infer<typeof updateAccountSchema>;
