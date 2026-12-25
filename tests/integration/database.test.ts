import mongoose, { Schema } from 'mongoose';
import { connectDatabase } from '../../src/config/database';
import {
  clearTestDatabase,
  startTestDatabase,
  stopTestDatabase,
  testConnectOptions,
} from '../helpers/database';

const Sample = mongoose.model(
  'Sample',
  new Schema({ name: { type: String, required: true, unique: true } }),
);

describe('database connection', () => {
  beforeAll(startTestDatabase);
  afterEach(clearTestDatabase);
  afterAll(stopTestDatabase);

  it('connects and stores documents', async () => {
    await Sample.create({ name: 'first' });

    expect(mongoose.connection.readyState).toBe(mongoose.ConnectionStates.connected);
    expect(await Sample.countDocuments()).toBe(1);
  });

  it('clears every collection between tests', async () => {
    await Sample.create({ name: 'first' });
    await clearTestDatabase();

    expect(await Sample.countDocuments()).toBe(0);
  });

  it('has unique indexes ready, so simultaneous duplicates are rejected', async () => {
    const results = await Promise.allSettled([
      Sample.create({ name: 'same' }),
      Sample.create({ name: 'same' }),
    ]);

    expect(results.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected']);
  });
});

describe('database connection lifecycle', () => {
  it('disconnects', async () => {
    await startTestDatabase();
    await stopTestDatabase();

    expect(mongoose.connection.readyState).toBe(mongoose.ConnectionStates.disconnected);
  });

  it('fails when the server cannot be reached', async () => {
    await expect(
      connectDatabase('mongodb://127.0.0.1:1/none', {
        ...testConnectOptions,
        serverSelectionTimeoutMS: 200,
      }),
    ).rejects.toThrow('ECONNREFUSED');
  });
});
