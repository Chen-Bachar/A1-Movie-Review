/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  setupFiles: ['<rootDir>/tests/helpers/setEnv.ts'],
  // The first run downloads a MongoDB binary, which can take a few minutes.
  testTimeout: 300_000,
  restoreMocks: true,
  collectCoverageFrom: ['src/**/*.ts'],
  coverageThreshold: {
    './src/middleware/': { lines: 80 },
    './src/services/': { lines: 80 },
  },
};
