import { connectDatabase, disconnectDatabase } from '../config/database';
import { getAdminEnv, getEnv } from '../config/env';
import { User } from '../models/user.model';
import { getDuplicateKeyFields } from '../utils/duplicateKey';
import { hashPassword } from '../utils/password';
import type { RegisterInput } from '../validators/auth.validator';

/** Creates the admin. It never changes or promotes an existing account. */
export async function seedAdmin({
  username,
  email,
  password,
}: RegisterInput): Promise<'created' | 'already exists'> {
  const existing = await User.findOne({ email });
  if (existing?.role === 'admin') return 'already exists';

  const passwordHash = await hashPassword(password);
  try {
    await User.create({ username, email, passwordHash, role: 'admin' });
  } catch (error) {
    // The unique indexes reject an email or username that belongs to someone else.
    const field = getDuplicateKeyFields(error)?.[0];
    if (!field) throw error;
    throw new Error(`Another account already uses this ${field}. Nothing was changed.`, {
      cause: error,
    });
  }
  return 'created';
}

async function main(): Promise<void> {
  const admin = getAdminEnv();
  await connectDatabase(getEnv().MONGODB_URI);
  try {
    console.log(`Admin ${admin.email}: ${await seedAdmin(admin)}`);
  } finally {
    await disconnectDatabase();
  }
}

// Runs only through `npm run seed:admin`, not when a test imports this file.
if (require.main === module) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
