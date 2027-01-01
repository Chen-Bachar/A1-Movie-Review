# Movie Database & Reviews API

A REST API for managing movies, reviews, ratings and user accounts, built with Node.js, Express, TypeScript and MongoDB.

- [spec.md](spec.md) describes what the system does.
- [CLAUDE.md](CLAUDE.md) describes how we work on it.

## Setup

You need Node.js 26 and MongoDB 8.

1. Install the packages: `npm install`
2. Copy `.env.example` to `.env`.
3. Set `JWT_SECRET` to a random string of at least 32 characters. `.env.example` shows a command that makes one.
4. Start the server: `npm run dev`

To create an admin, set `ADMIN_USERNAME`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env`, then run `npm run seed:admin`. It is safe to run again.

The API documentation is at <http://localhost:3000/api-docs>.

## Commands

| Command | Does |
|---|---|
| `npm run dev` | Start and reload on changes |
| `npm run build`, then `npm start` | Compile, then run the compiled version |
| `npm run seed:admin` | Create the admin from `.env` |
| `npm test` | Run all tests |
| `npm run test:unit` | Run unit tests |
| `npm run test:integration` | Run integration tests |
| `npm run test:api` | Run API tests |
| `npm run test:coverage` | Run all tests with a coverage report |
| `npm run typecheck` | Check types |
| `npm run lint` | Check code style and common mistakes |
| `npm run format` | Format the code |

Tests use their own in-memory MongoDB. The first run downloads it, which can take a few minutes.
