import { app } from './app';
import { connectDatabase, disconnectDatabase } from './config/database';
import { loadEnv } from './config/env';

async function start(): Promise<void> {
  const env = loadEnv();
  await connectDatabase(env.MONGODB_URI);

  const server = app.listen(env.PORT, (error) => {
    if (error) {
      fail(error);
      return;
    }
    console.log(`Server running at http://localhost:${env.PORT} (docs at /api-docs)`);
  });

  const stop = () => {
    server.close(() => {
      disconnectDatabase().then(() => process.exit(0), fail);
    });
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
}

function fail(error: unknown): never {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

start().catch(fail);
