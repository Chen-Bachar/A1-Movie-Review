# Movie Database & Reviews REST API: Specification

Status: approved on 2026-12-25. Each feature still needs its own approval before any code is written.

`CLAUDE.md` says how we work. This file says what the system does. If they disagree about behavior, this file wins.

## Contents

1. [Overview and goals](#1-overview-and-goals)
2. [Functional requirements](#2-functional-requirements)
3. [Non-functional requirements](#3-non-functional-requirements)
4. [Decisions and reasoning](#4-decisions-and-reasoning)
5. [Roles, authentication and authorization](#5-roles-authentication-and-authorization)
6. [Business rules](#6-business-rules)
7. [Data models](#7-data-models)
8. [Rating calculation](#8-rating-calculation)
9. [Movie deletion](#9-movie-deletion)
10. [API conventions](#10-api-conventions)
11. [Endpoints](#11-endpoints)
12. [Validation rules](#12-validation-rules)
13. [Error handling](#13-error-handling)
14. [Swagger documentation](#14-swagger-documentation)
15. [Architecture and project structure](#15-architecture-and-project-structure)
16. [Configuration](#16-configuration)
17. [Testing strategy and test cases](#17-testing-strategy-and-test-cases)
18. [Assumptions, limits and out of scope](#18-assumptions-limits-and-out-of-scope)
19. [Requirements traceability](#19-requirements-traceability)

## 1. Overview and goals

A backend REST API where people register, add movies to a shared catalog, and review them. Anyone can browse. Each movie shows how many reviews it has and their average rating.

Goals:

- Meet every requirement of the course assignment.
- Keep a clean separation between HTTP handling, business rules and data access.
- Build with Test-Driven Development, so every rule in this file has a test.
- Stay simple enough to explain line by line.

## 2. Functional requirements

| ID | Requirement |
|---|---|
| FR-1 | A guest can register an account and log in. |
| FR-2 | Login returns a JWT that authenticates later requests. |
| FR-3 | A logged-in user can view their own account. |
| FR-4 | A logged-in user can create a movie, which is linked to them. |
| FR-5 | A movie's creator or an admin can update or delete the movie. |
| FR-6 | Anyone can search, filter, sort and page through movies. |
| FR-7 | Anyone can retrieve one movie, with its review count and average rating. |
| FR-8 | A logged-in user can review a movie once, with a rating and text. |
| FR-9 | Anyone can read the reviews of a movie. |
| FR-10 | A review's author can update it. |
| FR-11 | A review's author or an admin can delete it. |
| FR-12 | Ratings reflect every review change immediately. |
| FR-13 | Deleting a movie deletes its reviews. |
| FR-14 | Interactive API documentation is available. |
| FR-15 | A logged-in user can update their own details, and only their own. |

### 2.1 Scope of user management

**In scope:** registration, login, JWT authentication, user roles, permissions, retrieving the current user's own profile (`GET /auth/me`), and updating the current user's own username, email and password (`PATCH /auth/me`).

**Out of scope:** editing another user's account, deleting an account, and public user-management endpoints, such as listing users, viewing another user's profile or changing a role.

Because accounts are never deleted through the API, a movie's creator and a review's author always exist. Movies and reviews store the user's id, not their name, so a changed username appears on them immediately.

## 3. Non-functional requirements

| ID | Requirement |
|---|---|
| NFR-1 | **Stack:** Node.js 26 LTS, Express 5, TypeScript 6.0.x in strict mode, MongoDB, Mongoose 9. |
| NFR-2 | **Architecture:** routes, middleware, controllers, services and models have separate responsibilities (section 15). |
| NFR-3 | **Security:** passwords are hashed with bcrypt and never returned or logged. Secrets come only from environment variables. |
| NFR-4 | **Validation:** all bodies, path parameters and query strings are validated before a controller runs. |
| NFR-5 | **Errors:** one middleware formats every error. Internal details never reach the client. |
| NFR-6 | **Testing:** unit, integration and API tests, written before the code. Every feature includes unit tests. At least 80% line coverage for services and middleware. |
| NFR-7 | **Documentation:** every `/api/v1` endpoint appears in Swagger. |
| NFR-8 | **Scale:** suited to thousands of movies, not millions. List responses are always paginated. |
| NFR-9 | **Version control:** Git, hosted at <https://github.com/Chen-Bachar/A1-Movie-Review>. Each feature is developed on its own new branch. Claude commits and pushes only after the developer's approval, and only the developer opens pull requests. `.env` is never committed. |

## 4. Decisions and reasoning

These answer the questions the assignment leaves open.

| # | Question | Decision | Reasoning |
|---|---|---|---|
| D1 | Which endpoints need authentication? | Every movie and review write, `GET /auth/me` and `PATCH /auth/me`. Registration, login, and all movie and review reads are public. | Browsing should be easy, and every change to the catalog needs an accountable user. Registration and login must be public because they come before having a token. |
| D2 | Which roles exist? | `user` and `admin`. | Two roles are enough to show role-based permissions. |
| D3 | Who can create a movie? | Any logged-in user. | The assignment links each movie to the user who created it, so users are expected to add them. |
| D4 | Who can edit or delete a movie? | Its creator, or an admin. | Protects each user's work while letting an admin correct the shared catalog. |
| D5 | Who can edit a review? | Only its author. Admins cannot. | A review is a personal opinion. Editing it would put words in someone else's mouth. |
| D6 | Who can delete a review? | Its author, or an admin. | Admins need to remove abusive content. |
| D7 | How does someone become an admin? | A seed script that reads environment variables. Registration always creates a `user`. | Nobody can grant themselves admin rights through the API. |
| D8 | What happens when a movie with reviews is deleted? | Its reviews are deleted too, permanently. | Reviews without a movie are meaningless. The accepted consequences are listed in section 9.1. |
| D20 | Does deletion use a transaction? | No. Ordered steps and a re-check handle failures and concurrent reviews. | Transactions need MongoDB to run as a replica set, both locally and in tests. Adding them requires both team members' approval first. |
| D9 | What ratings are allowed? | Whole numbers from 1 to 5. | Familiar, and simple to validate. |
| D10 | Can a user review a movie more than once? | No. A second attempt returns 409. They can edit the first review. | Stops one user from skewing the average. |
| D11 | Can users review a movie they added? | Yes. | Adding a movie to the catalog does not mean having made it. |
| D12 | Which fields are mandatory? | Movie: title, release year, genre, director. Review: rating, content. | These identify a movie. Cast and description may be unknown at first. |
| D13 | Are duplicate movies allowed? | No. Title, release year and director together must be unique, ignoring letter case. | Prevents reviews from being split across copies. Remakes still fit, since the year or director differs. |
| D14 | What is the average when there are no reviews? | `averageRating: null`, `reviewCount: 0`. | `0` would look like a terrible score. |
| D15 | Are averages stored? | No. They are calculated from the reviews on each read. | There is no second copy to go out of date. It costs more per read, which is fine at this size. |
| D16 | How is search done? | Filters on title, genre, director, cast, year range and minimum rating, with sorting and paging. | Covers normal use without a separate search engine. |
| D17 | How long do logins last? | JWTs expire after 1 hour. No refresh tokens. | Limits the damage of a stolen token without extra endpoints and storage. |
| D18 | `PUT` or `PATCH`? | `PATCH`. | Clients send only the fields that change. |
| D19 | Why TypeScript 6 and not 7? | The current `ts-jest` (29.4.15) requires TypeScript below 7. | Keeps Jest working. Revisit when `ts-jest` supports 7. |
| D21 | Who can edit an account? | Only its owner. Not even an admin can edit someone else's. | Personal details belong to the user. The endpoint takes the user from the token and has no user id, so there is no way to name another account. |
| D22 | Does changing a password need the current one? | Yes. Changing only the username or email does not. | Stops someone who finds an open session or a stolen token from taking over the account's password. |

## 5. Roles, authentication and authorization

### 5.1 Permission matrix

| Action | Guest | User | Admin |
|---|---|---|---|
| Register, log in | Yes | Yes | Yes |
| View own account | No | Yes | Yes |
| Update own account | No | Yes | Yes |
| Update another user's account | No | No | No |
| Search and view movies | Yes | Yes | Yes |
| Read reviews | Yes | Yes | Yes |
| Create a movie | No | Yes | Yes |
| Update a movie | No | Own | Any |
| Delete a movie | No | Own | Any |
| Create a review | No | Yes | Yes |
| Update a review | No | Own | Own |
| Delete a review | No | Own | Any |

### 5.2 Authentication

| Endpoints | Token |
|---|---|
| `POST /auth/register`, `POST /auth/login` | Not needed |
| `GET /movies`, `GET /movies/:movieId`, `GET /movies/:movieId/reviews` | Not needed |
| `GET /auth/me`, `PATCH /auth/me` | **Required** |
| `POST /movies`, `PATCH` and `DELETE /movies/:movieId` | **Required** |
| `POST /movies/:movieId/reviews`, `PATCH` and `DELETE /reviews/:reviewId` | **Required** |

- Clients send `Authorization: Bearer <token>`.
- Tokens are signed with HS256 using `JWT_SECRET`. Verification must accept only HS256.
- Payload: `sub` (user id), `role`, plus the standard `iat` and `exp`.
- A missing, malformed, invalid or expired token on a protected endpoint returns 401.
- Public endpoints ignore the `Authorization` header, so an expired token never blocks login or browsing.
- Logging out means the client discards its token. There is no server endpoint.
- The role in the token is trusted until expiry. This is safe because no endpoint changes a role.

### 5.3 Authorization

- The `authenticate` middleware identifies the user and sets `req.user = { id, role }`.
- **Services** handle "owner or admin" checks, and the author-only check for updating a review, because they need the stored document to know who the owner is.
- **Middleware** handles role checks only for endpoints limited to a single role. There are currently none.
- `PATCH /auth/me` needs no ownership check, because it always acts on the user in the token.
- A logged-in user without permission gets 403.

### 5.4 Order of checks

Every request is checked in this order, and the first failure is returned:

1. Authentication, on endpoints that require a token (401)
2. Validation of path, query and body (400)
3. Resource exists (404)
4. Permission (403)
5. Conflict (409)

A password change has one extra check: a wrong `currentPassword` returns 401 `INVALID_CREDENTIALS`, after validation and before conflicts.

A body that cannot be parsed fails before all of these with 400.

### 5.5 Creating the admin

`npm run seed:admin` reads `ADMIN_USERNAME`, `ADMIN_EMAIL` and `ADMIN_PASSWORD`, applying the registration validation rules.

- If neither the email nor username exists, it creates the admin.
- If an admin with that email exists, it changes nothing and exits successfully.
- If the email or username belongs to any other account, it changes nothing and exits with an error. It never promotes an existing user.

An admin who changes their own username or email should update the `ADMIN_` variables too. Otherwise, running the script again may fail or create a second admin.

## 6. Business rules

**Users**

- BR-1: Usernames and emails are each unique, ignoring letter case.
- BR-2: Registration always assigns the role `user`. A request that sends `role` is rejected with 400.
- BR-3: A failed login gives the same response for an unknown email and a wrong password.
- BR-15: A user may update only their own username, email and password. Nobody can update another user's account, not even an admin. A request that sends `role` or any other field is rejected with 400.
- BR-16: Changing the password requires the correct current password.

**Movies**

- BR-4: `createdBy` comes from the token and never changes. A request that sends it is rejected with 400.
- BR-5: Only the creator or an admin may update or delete a movie.
- BR-6: Title, release year and director together are unique, ignoring letter case, on both create and update.
- BR-7: Every movie response includes `averageRating` and `reviewCount`.

**Reviews**

- BR-8: A review belongs to one existing movie and one user. Neither changes after creation.
- BR-9: A user has at most one review per movie. After deleting it, they may write a new one.
- BR-10: Users and admins may review any movie, including one they created.
- BR-11: Only the author may update a review.
- BR-12: Only the author or an admin may delete a review.

**Ratings and deletion**

- BR-13: Ratings are always calculated from the current reviews (section 8).
- BR-14: Deleting a movie deletes all of its reviews (section 9).

## 7. Data models

Relationships:

```text
User 1 ──── * Movie     (Movie.createdBy)
User 1 ──── * Review    (Review.user)
Movie 1 ─── * Review    (Review.movie)
```

Documents refer to each other by `ObjectId`. Reviews are a separate collection, not embedded in movies, so they can be paged and uniquely indexed. All schemas use `timestamps: true`.

### 7.1 User

| Field | Type | Rules |
|---|---|---|
| `_id` | ObjectId | Generated |
| `username` | String | Required, trimmed, 3–30 characters |
| `email` | String | Required, trimmed, lowercase |
| `passwordHash` | String | Required, `select: false` |
| `role` | String | `user` or `admin`, default `user` |
| `createdAt`, `updatedAt` | Date | Generated |

Indexes: unique `email`; unique `username` with collation `{ locale: 'en', strength: 2 }`.

### 7.2 Movie

| Field | Type | Rules |
|---|---|---|
| `_id` | ObjectId | Generated |
| `title` | String | Required, trimmed, 1–200 characters |
| `releaseYear` | Number | Required, whole number, 1 to the current year |
| `genre` | [String] | Required, 1–5 different values from the genre list |
| `director` | String | Required, trimmed, 1–100 characters |
| `cast` | [String] | Optional, 0–50 names, each 1–100 characters, default `[]` |
| `description` | String | Optional, up to 2000 characters, default `""` |
| `createdBy` | ObjectId → User | Required, immutable |
| `createdAt`, `updatedAt` | Date | Generated |

Indexes: unique `{ title: 1, releaseYear: 1, director: 1 }` with collation `{ locale: 'en', strength: 2 }`.

**Genre list** (exact spelling): `Action`, `Adventure`, `Animation`, `Biography`, `Comedy`, `Crime`, `Documentary`, `Drama`, `Family`, `Fantasy`, `History`, `Horror`, `Music`, `Musical`, `Mystery`, `Romance`, `Sci-Fi`, `Sport`, `Thriller`, `War`, `Western`.

`averageRating` and `reviewCount` are **not** stored. They exist only in responses.

### 7.3 Review

| Field | Type | Rules |
|---|---|---|
| `_id` | ObjectId | Generated |
| `movie` | ObjectId → Movie | Required, immutable |
| `user` | ObjectId → User | Required, immutable |
| `rating` | Number | Required, whole number 1–5 |
| `content` | String | Required, trimmed, 1–2000 characters |
| `createdAt`, `updatedAt` | Date | Generated |

Indexes: unique `{ movie: 1, user: 1 }`. Because it starts with `movie`, it also serves lookups by movie.

### 7.4 Index creation

The unique indexes enforce BR-1, BR-6 and BR-9 even when two requests arrive together. The server and the test setup must wait for index creation (`await Model.init()` for each model) before handling requests.

## 8. Rating calculation

- `reviewCount` is the number of reviews whose `movie` is this movie.
- `averageRating` is the sum of ratings divided by `reviewCount`, rounded to one decimal, with halves rounded up.
- With no reviews, `averageRating` is `null` and `reviewCount` is `0`.

| Ratings | `averageRating` | `reviewCount` |
|---|---|---|
| none | `null` | 0 |
| 4 | 4 | 1 |
| 5, 4, 4 | 4.3 | 3 |
| 5, 4, 4, 4 | 4.3 (from 4.25) | 4 |

Implementation notes:

- Use one shared aggregation for both the list and the single movie: `$lookup` the reviews, then compute the two values.
- Round with `floor(average × 10 + 0.5) ÷ 10`. Do not use MongoDB's `$round`, which rounds halves to the nearest even digit and would turn 4.25 into 4.2.
- Filtering by `minRating` and sorting by `averageRating` use the **rounded** value, so results always match what the client sees.
- `aggregate()` does not convert strings to ObjectIds. Convert ids explicitly.

Because nothing is stored, creating, updating or deleting a review needs no extra step. The next read is correct.

## 9. Movie deletion

Deleting a movie permanently deletes all of its reviews.

### 9.1 Consequences

- Reviews written by **other users** are deleted too, without their consent or any notice.
- A movie's creator can therefore remove criticism by deleting the movie. This is an accepted trade-off.
- Nothing can be restored. There is no soft delete or undo.
- If the same movie is added again, it is a new movie with a new id, no reviews and `averageRating: null`.
- Afterwards, the movie and its review list return 404 `MOVIE_NOT_FOUND`, and its former reviews return 404 `REVIEW_NOT_FOUND`.
- The Swagger description of this endpoint must warn that reviews are deleted.

### 9.2 Steps

`DELETE /movies/:movieId`, after the checks in section 5.4:

1. Delete all reviews of the movie.
2. Delete the movie. If it is already gone, because another request deleted it first, return 404.
3. Delete the movie's reviews once more, to remove any that were added between steps 1 and 2.
4. Return 204.

`POST /movies/:movieId/reviews` has a matching safeguard. After saving the review, it checks again that the movie exists. If it does not, it deletes the new review and returns 404 `MOVIE_NOT_FOUND`.

Together these cover every ordering. A review saved before the movie is deleted is removed by step 3. A review saved after that is removed by its own re-check.

### 9.3 Failures

| What fails | Result | State afterwards |
|---|---|---|
| Step 1 | 500, and the movie is not deleted | Movie remains. Some reviews may already be gone |
| Step 2 | 500 | Movie remains, but **its reviews are already gone**. Repeating the request completes the deletion |
| Step 3 | 204, and the error is logged on the server | Movie is gone. A review added during the deletion may be left behind |
| Cleanup in `POST` reviews | 500 | Movie is gone. That one review may be left behind |

- Reviews are deleted first so that a failed request can be repeated. In the reverse order, a failure would leave reviews with no movie, and a repeat would return 404.
- During a deletion, a reader may briefly see the movie with no reviews.
- If a movie or review is deleted while an update to it is in progress, the update returns 404 and does not recreate it.

### 9.4 Why there is no transaction

A transaction would make the deletion all-or-nothing and remove the partial results in section 9.3. MongoDB supports transactions only on a replica set or sharded cluster, so every developer would need to configure one locally, tests would need a replica-set version of the in-memory database, and services would have to pass a session through each query. For this project, that cost is higher than the benefit.

Do not add transactions without explaining this cost and getting both team members' approval.

## 10. API conventions

- Base path: `/api/v1`. All bodies are JSON.
- JSON fields and query parameters use `camelCase`.
- Responses use `id`, never `_id`, and never include `__v` or `passwordHash`.
- Dates are ISO 8601 in UTC.

Single resource:

```json
{ "data": { } }
```

List:

```json
{
  "data": [],
  "meta": { "page": 1, "limit": 10, "total": 42, "totalPages": 5 }
}
```

| `meta` field | Meaning |
|---|---|
| `page` | The page returned |
| `limit` | The maximum number of items per page |
| `total` | The number of **all** records that match the request, counted **after applying filters and before pagination** |
| `totalPages` | `total ÷ limit`, rounded up |

`total` is not the number of items in `data`, and not the size of the whole collection. For example, if 100 movies exist and 42 match `genre=Drama`, then `limit=10` gives `total: 42` and `totalPages: 5` on every page. For `GET /movies/:movieId/reviews`, `total` counts all reviews of that movie.

A page past the end returns 200 with an empty `data`. `total` and `totalPages` keep their real values there. When nothing matches, both are `0`.

Status codes:

| Code | Used for |
|---|---|
| 200 | Successful read, update or login |
| 201 | Created |
| 204 | Deleted, with no body |
| 400 | Invalid input |
| 401 | Not authenticated, or login failed |
| 403 | Authenticated but not allowed |
| 404 | Resource or route not found |
| 409 | Conflicts with existing data |
| 500 | Unexpected server error |

### 10.1 Response objects

**User**

```json
{
  "id": "676c0a1f2b3c4d5e6f708091",
  "username": "dana",
  "email": "dana@example.com",
  "role": "user",
  "createdAt": "2026-12-25T10:00:00.000Z"
}
```

**Movie**

```json
{
  "id": "676c0b2f2b3c4d5e6f708092",
  "title": "Arrival",
  "releaseYear": 2016,
  "genre": ["Drama", "Sci-Fi"],
  "director": "Denis Villeneuve",
  "cast": ["Amy Adams", "Jeremy Renner"],
  "description": "A linguist works to communicate with alien visitors.",
  "createdBy": { "id": "676c0a1f2b3c4d5e6f708091", "username": "dana" },
  "averageRating": 4.3,
  "reviewCount": 3,
  "createdAt": "2026-12-25T10:05:00.000Z",
  "updatedAt": "2026-12-25T10:05:00.000Z"
}
```

**Review**

```json
{
  "id": "676c0c3f2b3c4d5e6f708093",
  "movieId": "676c0b2f2b3c4d5e6f708092",
  "user": { "id": "676c0a1f2b3c4d5e6f708091", "username": "dana" },
  "rating": 5,
  "content": "Thoughtful and beautifully shot.",
  "createdAt": "2026-12-25T10:10:00.000Z",
  "updatedAt": "2026-12-25T10:10:00.000Z"
}
```

Public responses show a user's `id` and `username` only, never their email.

## 11. Endpoints

| Method | Path | Access | Success |
|---|---|---|---|
| POST | `/auth/register` | Public | 201 |
| POST | `/auth/login` | Public | 200 |
| GET | `/auth/me` | Logged in | 200 |
| PATCH | `/auth/me` | Logged in, own account only | 200 |
| GET | `/movies` | Public | 200 |
| POST | `/movies` | Logged in | 201 |
| GET | `/movies/:movieId` | Public | 200 |
| PATCH | `/movies/:movieId` | Creator or admin | 200 |
| DELETE | `/movies/:movieId` | Creator or admin | 204 |
| GET | `/movies/:movieId/reviews` | Public | 200 |
| POST | `/movies/:movieId/reviews` | Logged in | 201 |
| PATCH | `/reviews/:reviewId` | Author only | 200 |
| DELETE | `/reviews/:reviewId` | Author or admin | 204 |

Any endpoint can also return 500. Field rules are in section 12 and error codes in section 13.

### 11.1 `POST /auth/register`

Creates a `user` account. It does not log the user in.

```json
{ "username": "dana", "email": "dana@example.com", "password": "correct-horse" }
```

- **201:** `data` is a User.
- **Errors:** 400; 409 `USERNAME_TAKEN` or `EMAIL_TAKEN`.

### 11.2 `POST /auth/login`

```json
{ "email": "dana@example.com", "password": "correct-horse" }
```

- **200:** `{ "data": { "token": "<jwt>", "user": { } } }`, where `user` is a User.
- **Errors:** 400; 401 `INVALID_CREDENTIALS`.

### 11.3 `GET /auth/me`

- **200:** `data` is the logged-in User.
- **Errors:** 400; 401, including when the token's user no longer exists.

### 11.4 `GET /movies`

Lists and searches movies. All parameters are optional, and filters combine with AND.

| Parameter | Meaning | Default |
|---|---|---|
| `title` | Title contains this text, ignoring case | |
| `genre` | Movie has this genre (one exact value from the list) | |
| `director` | Director contains this text, ignoring case | |
| `cast` | Any cast name contains this text, ignoring case | |
| `yearFrom` | Released in or after this year | |
| `yearTo` | Released in or before this year | |
| `minRating` | `averageRating` is at least this. Excludes movies with no reviews | |
| `sortBy` | `createdAt`, `title`, `releaseYear`, `averageRating` or `reviewCount` | `createdAt` |
| `order` | `asc` or `desc` | `desc` |
| `page` | Page number, from 1 | `1` |
| `limit` | Items per page, 1–100 | `10` |

For a single year, set `yearFrom` and `yearTo` to the same value.

Example: `GET /api/v1/movies?genre=Drama&yearFrom=2010&minRating=4&sortBy=averageRating`

- **200:** a list of Movies.
- **Errors:** 400.

Rules:

- Search text is matched literally. Escape regular-expression characters before building the query.
- Title sorting ignores case.
- Ties are broken by `_id` in the same direction, so pages stay stable.
- When sorting by `averageRating`, movies with no reviews count as lowest: last in `desc`, first in `asc`.

### 11.5 `POST /movies`

```json
{
  "title": "Arrival",
  "releaseYear": 2016,
  "genre": ["Drama", "Sci-Fi"],
  "director": "Denis Villeneuve",
  "cast": ["Amy Adams", "Jeremy Renner"],
  "description": "A linguist works to communicate with alien visitors."
}
```

- **201:** `data` is the new Movie, with `averageRating: null` and `reviewCount: 0`.
- **Errors:** 400; 401; 409 `MOVIE_EXISTS`.

### 11.6 `GET /movies/:movieId`

- **200:** `data` is a Movie.
- **Errors:** 400 (malformed id); 404 `MOVIE_NOT_FOUND`.

### 11.7 `PATCH /movies/:movieId`

Body: any of the fields from 11.5, at least one. Fields that are not sent stay unchanged. Arrays are replaced, not merged.

```json
{ "description": "Updated description." }
```

- **200:** `data` is the updated Movie with its current rating values.
- **Errors:** 400; 401; 403; 404 `MOVIE_NOT_FOUND`; 409 `MOVIE_EXISTS`.

### 11.8 `DELETE /movies/:movieId`

Permanently deletes the movie and **all of its reviews**, including those by other users (section 9).

- **204:** no body.
- **Errors:** 400; 401; 403; 404 `MOVIE_NOT_FOUND`.

### 11.9 `GET /movies/:movieId/reviews`

Query: `page` and `limit`, as in 11.4. Newest first, with ties broken by `_id` descending.

- **200:** a list of Reviews, empty if there are none.
- **Errors:** 400; 404 `MOVIE_NOT_FOUND`.

### 11.10 `POST /movies/:movieId/reviews`

```json
{ "rating": 5, "content": "Thoughtful and beautifully shot." }
```

- **201:** `data` is the new Review.
- **Errors:** 400; 401; 404 `MOVIE_NOT_FOUND`, including when the movie is deleted during the request; 409 `REVIEW_EXISTS`.

### 11.11 `PATCH /reviews/:reviewId`

Body: `rating`, `content` or both.

```json
{ "rating": 4 }
```

- **200:** `data` is the updated Review.
- **Errors:** 400; 401; 403; 404 `REVIEW_NOT_FOUND`.

### 11.12 `DELETE /reviews/:reviewId`

- **204:** no body.
- **Errors:** 400; 401; 403; 404 `REVIEW_NOT_FOUND`.

### 11.13 `PATCH /auth/me`

Updates the logged-in user's own account. There is no endpoint for updating anyone else's.

Body: `username`, `email`, `password`, or any combination, at least one. Changing the password also requires `currentPassword`. Fields that are not sent stay unchanged.

```json
{ "username": "dana_k" }
```

```json
{ "password": "new-correct-horse", "currentPassword": "correct-horse" }
```

- **200:** `data` is the updated User, without any password.
- **Errors:** 400; 401 `UNAUTHORIZED`, including when the token's user no longer exists; 401 `INVALID_CREDENTIALS` when `currentPassword` is wrong; 409 `USERNAME_TAKEN` or `EMAIL_TAKEN`.

Rules:

- If any part is rejected, nothing is saved.
- The current token keeps working after any change, including a new password. The next login uses the new email and password.

## 12. Validation rules

Zod schemas validate requests. Mongoose schemas repeat the basic rules (required, type, range, allowed values) as a second line of defense.

General rules:

- Unknown body fields and unknown query parameters are rejected with 400. This also blocks attempts to set `role` or `createdBy`.
- Text is trimmed before its length is checked, except passwords, which are used exactly as sent.
- Body numbers must be JSON numbers. `"5"` is not a valid rating.
- Query numbers are converted from text. An empty or non-numeric value is rejected.
- Repeating a query parameter (`?genre=Drama&genre=War`) is rejected.
- Ids must be 24-character hexadecimal strings.
- A `PATCH` body must contain at least one known field. `null` is never accepted.
- `PATCH` must not apply defaults. Omitting `cast` must leave the cast unchanged, not reset it to `[]`.

| Field | Rule |
|---|---|
| `username` | 3–30 characters: letters, digits and underscore |
| `email` | Valid email, up to 254 characters, stored in lowercase |
| `password` (register and update) | At least 8 characters and at most 72 bytes in UTF-8, because bcrypt ignores anything longer |
| `password` (login) | Not empty |
| `currentPassword` | Not empty. Must be sent together with `password`: either one alone is rejected |
| `title` | 1–200 characters |
| `releaseYear` | Whole number, 1 to the current year. The current year is read for each request |
| `genre` | Array of 1–5 values from the genre list, with no repeats |
| `director` | 1–100 characters |
| `cast` | Array of 0–50 names, each 1–100 characters |
| `description` | 0–2000 characters |
| `rating` | Whole number, 1–5 |
| `content` | 1–2000 characters, not only spaces |
| `title`, `director`, `cast` (query) | 1–100 characters, with no null character |
| `yearFrom`, `yearTo` | Whole numbers, with `yearFrom` ≤ `yearTo` when both are sent |
| `minRating` | Number from 1 to 5, decimals allowed |
| `page` | Whole number, at least 1 |
| `limit` | Whole number, 1–100 |

## 13. Error handling

Every error has this shape. `details` appears only for `VALIDATION_ERROR`.

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [
      { "field": "rating", "message": "Rating must be a whole number from 1 to 5" }
    ]
  }
}
```

| Status | Code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Body, path or query breaks a rule |
| 400 | `INVALID_BODY` | Body is not valid JSON or is over 100 KB |
| 401 | `UNAUTHORIZED` | Token is missing, invalid or expired, or its user no longer exists |
| 401 | `INVALID_CREDENTIALS` | Wrong email or password at login, or wrong current password when changing it |
| 403 | `FORBIDDEN` | Not the owner, and no role that allows it |
| 404 | `MOVIE_NOT_FOUND` | No movie with this id |
| 404 | `REVIEW_NOT_FOUND` | No review with this id |
| 404 | `ROUTE_NOT_FOUND` | No such endpoint |
| 409 | `USERNAME_TAKEN` | Username is in use |
| 409 | `EMAIL_TAKEN` | Email is in use |
| 409 | `MOVIE_EXISTS` | Same title, year and director |
| 409 | `REVIEW_EXISTS` | User already reviewed this movie |
| 500 | `INTERNAL_ERROR` | Anything unexpected, including a failed movie deletion (section 9.3) |

How it works:

- Services throw an `AppError` with a status, code and message. The error middleware, registered last, turns it into a response.
- Services rely on the unique indexes to detect duplicates. They catch MongoDB error 11000 and throw the matching 409.
- Express 5 forwards rejected promises to the error middleware, so controllers need no `try/catch` or wrapper.
- Unexpected errors are logged on the server with their stack. The client receives only a generic message.
- Passwords, tokens and full request bodies are never logged.

## 14. Swagger documentation

- OpenAPI 3.0, generated by `swagger-jsdoc` from `@openapi` comments above each route.
- Interactive page at `/api-docs`, raw document at `/api-docs.json`. Both are public and outside `/api/v1`.
- Shared schemas (`User`, `Movie`, `Review`, `Error`, `PaginationMeta`, and each request body) live in `src/config/swagger.ts` and are referenced with `$ref`.
- A `bearerAuth` security scheme (HTTP bearer, JWT) is applied to every protected endpoint, so the "Authorize" button works.
- Each endpoint documents its summary, tag (`Auth`, `Movies` or `Reviews`), parameters, body with an example, and every success and error status listed in section 11.
- It must work both from source (`.ts`) and after building (`.js`), so comments must be kept in the build.

## 15. Architecture and project structure

```text
Request → route → authenticate → validate → controller → service → model → MongoDB
                        any error ↘ error middleware → JSON error
```

| Layer | Responsible for | Must not |
|---|---|---|
| Routes | Paths, middleware order, Swagger comments | Contain logic |
| Middleware | Authentication, role checks for single-role endpoints (currently none), validation, errors | Contain movie or review rules, including ownership and "owner or admin" checks |
| Controllers | Reading the request, calling one service, sending the response | Use Mongoose or decide permissions |
| Services | Business rules, ownership and "owner or admin" checks, data access through models | Use `req` or `res` |
| Models | Schemas, indexes, basic constraints | Contain business rules |
| Validators | Zod schemas and the types inferred from them | Access the database |

There is no separate repository layer. Mongoose models already do that job at this size.

```text
A1-Movie-Review/
├── CLAUDE.md
├── spec.md
├── README.md
├── .env.example
├── .gitignore
├── package.json
├── tsconfig.json
├── tsconfig.build.json
├── jest.config.js
├── eslint.config.js
├── src/
│   ├── server.ts            # connects to MongoDB, starts listening
│   ├── app.ts               # builds and exports the Express app
│   ├── config/              # env.ts, database.ts, swagger.ts
│   ├── routes/              # auth.routes.ts, movie.routes.ts, review.routes.ts
│   ├── controllers/         # auth.controller.ts, movie.controller.ts, review.controller.ts
│   ├── services/            # auth.service.ts, movie.service.ts, review.service.ts
│   ├── models/              # user.model.ts, movie.model.ts, review.model.ts
│   ├── middleware/          # authenticate.ts, validate.ts, notFound.ts, errorHandler.ts
│   ├── validators/          # auth.validator.ts, movie.validator.ts, review.validator.ts
│   ├── constants/           # genres.ts, roles.ts
│   ├── types/               # express.d.ts and shared types
│   ├── utils/               # AppError.ts, jwt.ts, password.ts, escapeRegex.ts, serializers.ts
│   └── scripts/             # seedAdmin.ts
└── tests/
    ├── helpers/             # database setup, test data builders
    ├── unit/
    ├── integration/
    └── api/
```

Technical notes:

- `app.ts` never connects or listens, so tests can import it.
- In Express 5, `req.query` cannot be reassigned. The `validate` middleware stores its converted output in `res.locals.validated`, and controllers read from there.
- The project uses CommonJS (`"type": "commonjs"`) with `module` set to `nodenext`, which works with Jest without experimental flags. List `node` and `jest` under `types` in `tsconfig.json`.

### 15.1 Packages and compatibility

Checked on 2026-12-25 against the npm registry. All of these versions are available, and npm resolved them together in strict peer-dependency mode with no conflicts. The project setup then installed them on Node.js 26 and confirmed that they build, start and pass tests together.

| Purpose | Packages |
|---|---|
| Runtime | `express` 5.3.0, `mongoose` 9.13.6, `zod` 4.6.7, `jsonwebtoken` 9.0.3, `bcryptjs` 3.0.3, `dotenv` 18.0.10, `swagger-jsdoc` 6.3.0, `swagger-ui-express` 5.0.1 |
| Development | `typescript` 6.0.3, `tsx` 4.23.16, `eslint` 10.17.0, `@eslint/js` 10.0.1, `typescript-eslint` 8.77.0, `prettier` 3.10.3 |
| Testing | `jest` 30.5.2, `ts-jest` 29.4.15, `supertest` 7.3.2, `mongodb-memory-server` 12.1.0 |
| Types | `@types/node` 26.6.12, `@types/express` 5.0.6, `@types/jsonwebtoken` 9.0.10, `@types/swagger-jsdoc` 6.0.4, `@types/swagger-ui-express` 4.1.8, `@types/jest` 30.0.0, `@types/supertest` 7.2.1 |

Limits that matter:

- **TypeScript must stay on 6.0.x.** `ts-jest` needs a version below 7, and `typescript-eslint` needs one below 6.1. Write `~6.0.3` in `package.json`.
- **`ts-jest` 29 is correct with Jest 30.** It officially supports both Jest 29 and 30.
- **Node.js 26** is in active LTS and accepted by every package.
- **MongoDB server** must be 4.4 to 9.0 for the driver that Mongoose uses. The in-memory test database runs 8.3.16 by default, so use MongoDB 8 locally to match.
- **Security notices:** `npm audit` reports 19 moderate issues and none higher. They come from `glob` and `minimatch`, inside `swagger-jsdoc` and Jest. They concern file-search patterns, and ours are fixed in our own configuration, never user input. Do not run `npm audit fix --force`, which would change approved versions.

`package-lock.json` is committed, so everyone installs the same versions. If a package is missing or incompatible, stop and ask both team members. Do not replace a package or change the stack without their approval.

`bcryptjs` is chosen over `bcrypt` because it is pure JavaScript and needs no native build on Windows. Use a cost of 10.

## 16. Configuration

`src/config/env.ts` is the only file that reads `process.env`. It validates the values at startup and stops the process with a clear message if any is missing or invalid.

| Variable | Required | Example or default |
|---|---|---|
| `NODE_ENV` | No | `development` |
| `PORT` | No | `3000` |
| `MONGODB_URI` | Yes | `mongodb://localhost:27017/movie-reviews` |
| `JWT_SECRET` | Yes | A random string of at least 32 characters |
| `JWT_EXPIRES_IN` | No | `1h` |
| `ADMIN_USERNAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Only for `seed:admin` | |

`.env` is ignored by Git. `.env.example` lists every variable with no real secrets.

## 17. Testing strategy and test cases

### 17.1 Levels

| Level | Tests | Database | Tools |
|---|---|---|---|
| Unit | One service, middleware, validator or utility alone | None, models are mocked | Jest |
| Integration | Services with real models, indexes and aggregations | In-memory MongoDB | Jest, `mongodb-memory-server` |
| API | Full HTTP requests through the Express app | In-memory MongoDB | Jest, Supertest |

### 17.2 TDD process

For each rule: write a failing test, write the least code that passes, then refactor with tests green. Tests must not depend on each other. Clear collections between tests, and never use a real database.

Suggested build order: setup and error handling, authentication, movies, reviews, ratings, search, movie deletion, Swagger.

### 17.3 Unit test cases

| ID | Case |
|---|---|
| U-1 | Password hashing: the hash differs from the password, and verification accepts only the right one |
| U-2 | JWT: a signed token verifies; an expired, tampered or wrongly signed token fails |
| U-3 | `authenticate`: sets `req.user` for a valid token; gives 401 for a missing header, wrong scheme or bad token |
| U-4 | `validate`: passes on converted data; reports each invalid field |
| U-5 | Error middleware: formats `AppError`; hides details of unexpected errors |
| U-6 | Movie validator: test each required field missing/empty individually (title, releaseYear, genre, director); test each field's type and length/range limits individually (title 1–200, releaseYear 1 to the current year, genre 1–5 unique allowed values, director 1–100, cast 0–50 items of 1–100, description 0–2000); reject unknown fields |
| U-7 | Movie `PATCH` validator: rejects an empty body; does not add defaults |
| U-8 | Review validator: test missing rating and missing content individually; reject invalid ratings (0, 6, 3.5, `"5"`); reject blank/whitespace-only content and content over 2000 characters |
| U-9 | Query validator: applies defaults; rejects limit 101, page 0, `yearFrom` > `yearTo` and repeated parameters |
| U-10 | Movie service: creator and admin may update and delete; another user gets 403; missing movie gives 404 |
| U-11 | Review service: only the author may update; an admin gets 403 |
| U-12 | Review service: author and admin may delete; another user gets 403 |
| U-13 | Search text such as `.*` and `(` is escaped |
| U-14 | Movie deletion runs the steps in section 9.2 in order |
| U-15 | If deleting reviews fails (step 1), the movie is not deleted and the error is passed on |
| U-16 | If deleting the movie fails (step 2), the error is passed on and success is not reported |
| U-17 | If the second review cleanup fails (step 3), the error is logged and the deletion still succeeds |
| U-18 | If the movie is gone at step 2, the service gives 404 |
| U-19 | Review creation: if the movie is gone after saving, the new review is deleted and the service gives 404 |
| U-20 | Account update validator: accepts any one of username, email, or both passwords together; rejects an empty body, `role`, other unknown fields, and either password alone |
| U-21 | Auth service: a wrong current password gives 401 and saves nothing; a correct one saves a new hash, never the password itself |

### 17.4 Integration test cases

| ID | Case |
|---|---|
| I-1 | Duplicate email or username, in different letter case, is rejected |
| I-2 | Duplicate movie, in different letter case, is rejected on create and update; a different year is accepted |
| I-3 | A second review by the same user is rejected, including when two are sent at once |
| I-4 | No reviews gives `null` and `0` |
| I-5 | Averages match every row of the table in section 8 |
| I-6 | Creating, updating and deleting a review each change the next read correctly |
| I-7 | Deleting the last review returns the movie to `null` and `0` |
| I-8 | Deleting a movie deletes its reviews and leaves other movies' reviews alone |
| I-9 | Each search filter works alone and combined |
| I-10 | Every sort works in both directions, with unrated movies lowest |
| I-11 | `minRating` uses the rounded average and excludes unrated movies |
| I-12 | Paging returns the right items, with no repeats between pages. With filters, `total` counts every match and is the same on every page, including one past the end |
| I-13 | Seed script creates an admin, can run twice, and never promotes an existing user |
| I-14 | After a forced failure at step 2, the movie remains with `null` and `0`, and repeating the deletion succeeds |
| I-15 | A review saved between steps 1 and 2 is removed by step 3 |
| I-16 | A review saved just after the movie is deleted is removed, and its creation gives 404 |
| I-17 | Deleting a movie while several users review it leaves no movie and no reviews of it |
| I-18 | Updating a review or movie that is deleted during the update gives 404 and does not recreate it |
| I-19 | Updating an account changes only the fields sent, and leaves every other user unchanged |
| I-20 | Updating to another user's username or email, in different letter case, is rejected. Sending your own current values, or changing only their letter case, is accepted |

Tests I-15 and I-16 must control the timing, by pausing one operation at the exact point with a Jest spy. Do not use random delays. I-17 is an extra check with real parallel requests.

### 17.5 API test cases

| ID | Case |
|---|---|
| A-1 | Register returns 201 without a password or hash |
| A-2 | Register with `role: "admin"` returns 400 |
| A-3 | Register with a taken email or username returns 409 with the right code |
| A-4 | Login returns 200 and a working token |
| A-5 | Login with an unknown email and with a wrong password return identical 401 responses |
| A-6 | `GET /auth/me` returns the user with a token, and 401 without |
| A-7 | Every protected endpoint returns 401 without a token |
| A-8 | Create movie returns 201 with the right `createdBy`; sending `createdBy` returns 400 |
| A-9 | Guests can list movies, view one, and read reviews |
| A-10 | Update and delete movie: creator succeeds, admin succeeds, another user gets 403 |
| A-11 | Create review returns 201; a second returns 409; for a missing movie returns 404 |
| A-12 | Update review: author gets 200; another user and an admin get 403 |
| A-13 | Delete review: author and admin get 204; another user gets 403 |
| A-14 | After a movie is deleted, it and its review list return 404 |
| A-15 | Malformed ids return 400; unknown ids return 404 |
| A-16 | Malformed JSON returns 400 `INVALID_BODY` |
| A-17 | An unknown route returns 404 `ROUTE_NOT_FOUND` |
| A-18 | Checks run in order: no token with a bad body gives 401; a non-owner with a bad body gives 400 |
| A-19 | `/api-docs.json` is served and contains all 13 endpoints |
| A-20 | Public movie and review responses never contain an email |
| A-21 | Register, login and every public read work with no token, and also with an expired one |
| A-22 | A movie deletion that fails returns 500 `INTERNAL_ERROR` with no internal details |
| A-23 | Two simultaneous deletions of the same movie return one 204 and one 404 |
| A-24 | `GET /movies` with a filter and a small `limit` returns `meta.total` for all matches, not the page size or the whole collection |
| A-25 | `PATCH /auth/me` returns 200 with the updated user and no password or hash; `GET /auth/me` then shows the same details |
| A-26 | `PATCH /auth/me` with a taken username or email returns 409 with the right code |
| A-27 | `PATCH /auth/me` with `role`, a user id, or an empty body returns 400, and the role stays the same |
| A-28 | After a password change, login works with the new password and fails with the old one |
| A-29 | A missing `currentPassword` returns 400, and a wrong one returns 401 `INVALID_CREDENTIALS`. The old password still works after both |
| A-30 | After a username change, existing movies and reviews show the new username |

## 18. Assumptions, limits and out of scope

Assumptions:

- No particular test library, rating scale or folder layout is required by the lecturer.
- There is one server and one MongoDB database.
- `genre` may hold more than one value, because most movies fit several.
- Usernames are public.

Known limits:

- A movie's owner can remove other people's reviews by deleting the movie, and a deletion that fails midway can remove reviews but keep the movie (section 9).
- Partial-text search scans the collection, and ratings are calculated on each read. Both suit this size only.
- A token stays valid until it expires. It cannot be revoked, not even by changing the password.

Out of scope: a frontend, image uploads, editing another user's account, account deletion, public user-management endpoints, changing roles, password reset, email verification, refresh tokens, likes or comments on reviews, rate limiting, CORS and deployment.

## 19. Requirements traceability

| Assignment requirement | Where |
|---|---|
| Create, update, delete movies | 11.5, 11.7, 11.8 |
| Search movies | 11.4 |
| Movie details with review count and average | 11.6, 8 |
| Movie fields, link to creator | 7.2 |
| Create, update, delete reviews | 11.10, 11.11, 11.12 |
| Reviews of a specific movie | 11.9 |
| Rating and text, link to movie and user | 7.3 |
| Who can edit or delete reviews | 5.1, D5, D6 |
| Average rating, review count, correct after changes | 8, I-4 to I-7 |
| User management scope | 2.1 |
| Registration and login | 11.1, 11.2 |
| Current user's profile | 11.3 |
| Updating own details (added by the team) | 11.13 |
| JWT authentication | 5.2 |
| Roles and permissions | 5.1, 5.3 |
| Node.js, Express, TypeScript, MongoDB, Mongoose | 3, 15 |
| Swagger / OpenAPI | 14 |
| Git and GitHub | NFR-9, and `CLAUDE.md` |
| Separation of concerns | 15 |
| Input validation | 12 |
| Centralized errors and status codes | 10, 13 |
| Environment variables | 16 |
| Unit, integration and API tests, TDD | 17 |
| Open decisions, with reasoning | 4 |
