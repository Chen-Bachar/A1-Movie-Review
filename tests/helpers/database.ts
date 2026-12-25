import os from 'node:os';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { connectDatabase, disconnectDatabase } from '../../src/config/database';

// The MongoDB driver loads `os` with a dynamic import, which Jest does not support
// in CommonJS projects. Without this, every connection fails inside Jest.
export const testConnectOptions = { runtimeAdapters: { os } };

let server: MongoMemoryServer | undefined;

export async function startTestDatabase(): Promise<void> {
  server = await MongoMemoryServer.create();
  await connectDatabase(server.getUri(), testConnectOptions);
}

export async function clearTestDatabase(): Promise<void> {
  const collections = Object.values(mongoose.connection.collections);
  await Promise.all(collections.map((collection) => collection.deleteMany({})));
}

export async function stopTestDatabase(): Promise<void> {
  await disconnectDatabase();
  await server?.stop();
  server = undefined;
}
