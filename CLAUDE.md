# Movie Database & Reviews API

REST API for movies, reviews, ratings and user accounts. University full stack assignment: keep it simple, standard and easy to explain.

**`spec.md` is the source of truth for behavior.** Read the relevant sections before any change. If the code and spec disagree, or the spec is silent, ask. Do not guess.

## Rules that always apply

"The developer" means the team member working with Claude in the current session.

1. **No code without the developer's approval.** Before each feature, describe what you will build, the files involved and the tests, then wait for an explicit yes. Approval covers that feature only. Tests count as code.
2. **Every feature gets its own new branch.** Create it from an up-to-date `main` before the first change. Never commit feature work directly to `main`.
3. **Every feature includes unit tests**, along with the integration and API tests that `spec.md` lists for it. A feature without unit tests is not done.
4. **Claude never opens a pull request.** The developer opens their own.
5. **Claude commits and pushes only after the developer approves the finished work.** Show the changes and the real test results first, then wait for an explicit yes. Approval to build a feature is not approval to commit or push it.
6. **No stack changes without both team members' approval.** This covers adding, replacing or upgrading beyond the versions in `spec.md` section 15.1, and using MongoDB transactions. Explain the reason and cost first.

## Stack

- Node.js 26 LTS, Express 5, TypeScript 6.0.x (strict), MongoDB, Mongoose 9
- Zod, `jsonwebtoken`, `bcryptjs`, `dotenv`, `swagger-jsdoc`, `swagger-ui-express`
- Jest, `ts-jest`, Supertest, `mongodb-memory-server`
- ESLint, Prettier, `tsx`

Exact checked versions are in `spec.md` section 15.1. Check them again before the first install. Keep TypeScript on `~6.0.3`, because `ts-jest` and `typescript-eslint` do not support newer versions. Do not run `npm audit fix --force`.

## Commands

Create these scripts during project setup and keep the names.

| Command | Does |
|---|---|
| `npm run dev` | Start with reload |
| `npm run build` / `npm start` | Compile / run the build |
| `npm test` | All tests |
| `npm run test:unit` / `test:integration` / `test:api` | One level |
| `npm run test:coverage` | Coverage report |
| `npm run typecheck` / `npm run lint` | Static checks |
| `npm run seed:admin` | Create the admin from `.env` |

## Architecture

```text
route → authenticate → validate → controller → service → model
```

- Routes: paths, middleware order, Swagger comments. No logic.
- Controllers: read the request, call one service, send the response. No Mongoose, no permission checks.
- Services: all business rules, ownership, and "owner or admin" checks. Never touch req/res; throw typed errors with status codes (handled by error middleware).
- Models: schemas and indexes.
- Middleware: authentication, role checks for single-role endpoints only (currently none), validation, errors.
- No repository layer.

```text
src/    server.ts, app.ts, config/, routes/, controllers/, services/, models/,
        middleware/, validators/, constants/, types/, utils/, scripts/
tests/  helpers/, unit/, integration/, api/
```

`app.ts` builds the app and never connects or listens. Only `server.ts` does.

## Code conventions

- No `any`. Infer request types from Zod schemas.
- Use `async`/`await`. Keep functions small, with early returns.
- Comments explain why, not what.
- Only `src/config/env.ts` reads `process.env`.

| Thing | Style | Example |
|---|---|---|
| Layer files | `name.layer.ts` | `movie.service.ts` |
| Other files | after their main export | `AppError.ts`, `errorHandler.ts` |
| Tests | `subject.test.ts` | `movie.service.test.ts` |
| Variables, functions, JSON fields | `camelCase` | `releaseYear` |
| Types, classes, models | `PascalCase` | `Movie` |
| Constants, env variables, error codes | `UPPER_SNAKE_CASE` | `MOVIE_EXISTS` |
| URL paths | lowercase plural nouns | `/movies/:movieId/reviews` |

## Authentication and authorization

- JWT in `Authorization: Bearer <token>`, HS256, 1 hour, payload `sub` and `role`.
- **Public:** `POST /auth/register`, `POST /auth/login`, and all movie and review reads.
- **Token required:** every movie and review create, update and delete, `GET /auth/me` and `PATCH /auth/me`.
- **Users:** each user may update only their own username, email and password. Nobody can update someone else's, not even an admin. Changing the password requires the current one.
- **Movies:** creator or admin may update and delete.
- **Reviews:** only the author may update, not even an admin. Author or admin may delete.
- Registration always creates a `user`. Admins come only from `seed:admin`.
- User management means registration, login, JWT, roles, permissions, and viewing and updating your own account. Editing another user's account, account deletion and public user-management endpoints are out of scope.
- Take the user id from the token, never from the request body.
- Check in this order: 401, 400, 404, 403, 409.

## Validation and errors

- Validate every body, path parameter and query with Zod. Reject unknown fields.
- `PATCH` schemas need at least one field and must not apply defaults.
- Services throw `AppError(status, code, message)`. Only `errorHandler` formats error responses.
- Let unique indexes detect duplicates, and turn MongoDB error 11000 into a 409.
- Success is `{ data }`, or `{ data, meta }` for lists. `meta.total` counts all matches after filters and before pagination. Errors are `{ error: { code, message, details? } }`.
- Never return or log passwords, hashes or tokens. Never send internal error details to the client.

## Easy mistakes in this project

- Express 5 does not allow reassigning `req.query`. Read validated input from `res.locals.validated`.
- Express 5 handles rejected promises. Do not add an async wrapper.
- `aggregate()` does not convert strings to ObjectIds.
- Do not use `$round` for averages, and do not store averages on the movie. See `spec.md` section 8.
- Escape user text before using it in a regular expression.
- Inside Jest, connect with `testConnectOptions` from `tests/helpers/database.ts`. Without it, every MongoDB connection fails.
- Wait for `Model.init()` before testing a unique index.
- Deleting a movie permanently deletes everyone's reviews of it. Follow the exact steps in `spec.md` section 9.2, including the second cleanup and the re-check when a review is created.

## Testing and TDD

1. Pick a rule from `spec.md` and its test case (section 17).
2. Write the test and see it fail for the right reason.
3. Write the least code that makes it pass.
4. Refactor with tests green.

- **Unit:** mocked models, no database. **Integration:** services with in-memory MongoDB. **API:** Supertest through `app.ts`.
- Cover the failures (401, 403, 404, 409, validation), not only success. Movie deletion also needs the failure and concurrency tests in `spec.md` section 17.
- Tests are independent. Clear collections between them. Never use a real database.
- A bug fix starts with a test that reproduces it.
- Keep at least 80% line coverage for services and middleware.
- Never skip or weaken a test to make it pass.

## Swagger

- Write the `@openapi` comment in the same change as the route.
- Include summary, tag, parameters, body example, and every status in `spec.md` section 11.
- Reuse shared schemas from `src/config/swagger.ts`. Mark protected endpoints with `bearerAuth`.
- Check the result at `/api-docs`.

## Git

- `main` always passes its tests. One new branch per feature, such as `feature/movie-search`. Fixes use `fix/review-permissions`.
- Use Conventional Commits: `feat:`, `fix:`, `test:`, `docs:`, `refactor:`, `chore:`.
- Keep commits small. Commit tests with the code they cover.
- After approval, Claude commits and pushes the feature branch. The developer then opens the pull request and merges it.
- Never commit `.env`, `node_modules/`, `dist/` or `coverage/`. Update `.env.example` when a variable is added.

## Working on a task

1. Read the relevant parts of `spec.md`.
2. Pick one feature, following the build order in section 17.2. Present the plan and wait for the developer's approval.
3. Create a new branch for it.
4. Follow the TDD steps above, starting with unit tests.
5. If behavior must change, get approval and update `spec.md` first, and this file if needed.
6. Before calling it done, run `npm run typecheck`, `npm run lint` and `npm test`, and report the real results.
7. Show the developer the finished work and stop. Commit and push only after an explicit yes. Never open the pull request.
