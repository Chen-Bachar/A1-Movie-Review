import mongoose, { type ConnectOptions } from 'mongoose';

/** Connects, then waits for indexes, because unique indexes enforce business rules. */
export async function connectDatabase(uri: string, options: ConnectOptions = {}): Promise<void> {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000, ...options });
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
}
