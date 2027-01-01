import dotenv from 'dotenv';
import { z } from 'zod';
import { registerSchema, type RegisterInput } from '../validators/auth.validator';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z
    .string()
    .regex(/^\d+$/, 'Must be a whole number')
    .transform(Number)
    .pipe(z.number().min(1).max(65535))
    .default(3000),
  MONGODB_URI: z
    .string()
    .regex(/^mongodb(\+srv)?:\/\//, 'Must start with mongodb:// or mongodb+srv://'),
  JWT_SECRET: z.string().min(32),
  JWT_EXPIRES_IN: z
    .string()
    .regex(/^\d+[smhd]$/, 'Must be a number followed by s, m, h or d')
    .default('1h'),
});

// The admin follows the same rules as a registration.
const adminEnvSchema = z.object({
  ADMIN_USERNAME: registerSchema.shape.username,
  ADMIN_EMAIL: registerSchema.shape.email,
  ADMIN_PASSWORD: registerSchema.shape.password,
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: NodeJS.ProcessEnv): Env {
  return parseWith(envSchema, source);
}

export function parseAdminEnv(source: NodeJS.ProcessEnv): RegisterInput {
  const admin = parseWith(adminEnvSchema, source);
  return {
    username: admin.ADMIN_USERNAME,
    email: admin.ADMIN_EMAIL,
    password: admin.ADMIN_PASSWORD,
  };
}

function parseWith<T>(schema: z.ZodType<T>, source: NodeJS.ProcessEnv): T {
  const result = schema.safeParse(source);
  if (result.success) return result.data;

  const problems = result.error.issues.map(
    (issue) => `- ${issue.path.join('.')}: ${issue.message}`,
  );
  throw new Error(`Invalid environment variables:\n${problems.join('\n')}`);
}

let env: Env | undefined;

/** Reads `.env` and the process environment on the first call, then reuses the result. */
export function getEnv(): Env {
  if (!env) {
    dotenv.config({ quiet: true });
    env = parseEnv(process.env);
  }
  return env;
}

/** Needed only by the `seed:admin` script, so the server starts without these variables. */
export function getAdminEnv(): RegisterInput {
  dotenv.config({ quiet: true });
  return parseAdminEnv(process.env);
}
