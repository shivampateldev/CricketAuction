# AuctionZone — Phase 3 Backend Architecture

**Stack:** Express.js, TypeScript, Prisma ORM, Socket.IO, JWT, PostgreSQL
**Scope:** Documentation only — no code. Builds directly on Phase 1's layering/repository/service decisions and Phase 2's frontend contract expectations.

---

## 1. Project Structure

```
server/src/
  config/            → env-driven config (DB URL, Redis URL, JWT secrets, CORS, rate-limit thresholds)
  constants/         → enums (roles, auction status, error codes)
  middleware/        → auth, role-gating, validation, rate limiting, centralized error handler
  validation/        → Zod schemas per resource (request/response shape)
  dto/               → TypeScript types/interfaces derived from Zod schemas (z.infer) — see §10
  sockets/           → Socket.IO bootstrap, Redis adapter wiring, per-feature event handlers
  features/
    auth/            → controller, service, repository, routes
    auction/         → auction lifecycle
    bidding/         → bid engine (highest test coverage)
    team/            → team + purse
    player/          → player pool
    admin/           → override/dispute endpoints
  services/          → cross-feature infra services (email, Redis lock, file storage)
  engines/           → the four core domain engines (§7) — kept separate from features/ because they are pure orchestration logic invoked by multiple features, not owned by one
  jobs/              → cron/background job definitions
  utils/             → pure helpers
  db/                → Prisma client bootstrap, migrations, seeds
  logger/            → structured logger setup
tests/               → mirrors src/ 1:1
```

This mirrors Phase 1 §6.1 exactly, with two additions specific to this stack: `dto/` (TypeScript needs an explicit types layer that plain JS didn't) and `engines/` (the spec calls out four named engines that are reused across multiple features, so they get their own top-level seam rather than living inside one feature folder).

---

## 2. Layered Architecture (Recap + TS-Specific Notes)

Same strict dependency rule as Phase 1 §2.2: **Route → Middleware → Controller → Service → Repository → Prisma**. TypeScript adds one enforcement mechanism Phase 1 didn't have available in plain JS: **interfaces define each layer's contract**, so a service can depend on a `BidRepository` interface rather than a concrete Prisma implementation — this is what makes the repositories swappable/mockable in unit tests (Phase 1 §2.9) provable at compile time, not just by convention.

### Controller Layer
Parses `req`, validates shape via the matching Zod schema (middleware does this *before* the controller runs — the controller can trust `req.body` is already shaped correctly), calls exactly one service method, maps the result to an HTTP response. Controllers never contain `if (role === ...)` branching — that's middleware's job — and never construct Prisma queries directly.

### Service Layer
Owns business rules and orchestration. Each service receives its repository dependencies via constructor injection (§9). Services throw typed domain exceptions (§6) rather than returning HTTP-shaped errors — they have no concept of status codes, which keeps them transport-agnostic (callable identically from a REST controller or a socket event handler, per Phase 1 §3.5's requirement that bid logic isn't duplicated between transports).

### Repository Layer
One repository per Prisma model/aggregate. Every method returns a Prisma-generated type (or a thin domain type derived from it) — no raw SQL, no query building outside this layer. Multi-step writes that must be atomic (e.g., place-bid: lock row, validate, update, insert history) are wrapped in `prisma.$transaction(...)` here, since the repository is the only layer that knows about the database transaction boundary.

### Validation Layer
Zod schemas, one per request shape (e.g., `createAuctionSchema`, `placeBidSchema`). These are also the source `dto/` types are inferred from (§10), so the validated shape and the TypeScript type can never drift apart — a schema change automatically changes the type.

---

## 3. Middleware

| Middleware | Responsibility |
|---|---|
| `authenticate` | Verifies JWT access token, attaches `req.user` (id, role, org context) |
| `authorize(roles[])` | Rejects if `req.user.role` isn't in the allowed set — the actual security boundary referenced in Phase 1 §4 |
| `validate(schema)` | Parses `req.body`/`req.params`/`req.query` against a Zod schema; on failure, throws a `ValidationError` caught by the centralized error handler |
| `rateLimit(config)` | Per-route limits (e.g., bid-placement endpoint capped tighter than read endpoints) — backed by Redis so limits hold across multiple server instances (Phase 1 §10.2) |
| `errorHandler` | Final middleware; maps domain exceptions (§6) to HTTP status + consistent error body shape; logs unexpected errors with full context, never leaks stack traces to the client in production |
| `requestLogger` | Structured access log per request (method, route, status, duration, user id) — see §13 |

---

## 4. Authentication & Authorization

- **Authentication:** JWT access tokens (short-lived, ~15 min) signed with a server secret; refresh tokens (long-lived, httpOnly secure cookie) stored hashed in the database so a leaked DB doesn't directly yield usable refresh tokens. Matches Phase 1 §3.1.
- **Authorization:** a single `can(user, action, resource)` policy function (Phase 1 §4's forward-looking design for Super Admin) used by both the `authorize` middleware (coarse, route-level) and inline service checks (fine-grained, e.g., "is this user the leader of *this specific* team" — a check that can't be expressed as a static route-level role gate because it depends on the request's specific resource).
- **JWT Refresh strategy:** refresh-token rotation — every refresh issues a new refresh token and invalidates the old one (detects token theft: if an old, already-rotated refresh token is ever presented again, all sessions for that user are revoked, since it indicates a stolen token being replayed).

---

## 5. Error Handling & Exception Strategy

A small hierarchy of typed domain exceptions, each mapped to exactly one HTTP status by the central error handler:

| Exception | HTTP status | Example |
|---|---|---|
| `ValidationError` | 400 | Malformed bid payload |
| `AuthenticationError` | 401 | Missing/expired token |
| `AuthorizationError` | 403 | Viewer attempting to bid |
| `NotFoundError` | 404 | Auction id doesn't exist |
| `ConflictError` | 409 | Bid below current bid; auction already started |
| `RateLimitError` | 429 | Too many bid attempts in a window |
| `InternalError` (fallback) | 500 | Unexpected — logged with full stack, generic message to client |

Services throw these directly (`throw new ConflictError('Bid must exceed current bid')`); they never know they'll become an HTTP response — only the error-handler middleware knows the exception→status mapping, keeping that mapping in exactly one place.

---

## 6. DTO Strategy

Every API boundary (request in, response out) has an explicit DTO type, generated via `z.infer<typeof schema>` from the validation schemas (§2) rather than hand-written separately — this guarantees the runtime-validated shape and the compile-time type are always identical, eliminating an entire class of "the type says this field is required but the validator allows it to be missing" bugs. Internal domain objects (what services pass to each other) are **not** the same types as DTOs — a `Bid` domain object may carry internal fields (e.g., an internal lock token) that should never serialize into an API response; explicit mapping at the controller boundary prevents accidental field leakage.

---

## 7. Business Logic — The Four Engines

These are the core domain logic, deliberately named and separated because each has a distinct responsibility and risk profile:

### Auction Engine
Owns auction lifecycle state transitions (`draft → ready → live → paused → completed`) and enforces which transitions are legal from which state (e.g., you cannot `start` a `completed` auction). Selects the next player from the pool (sequential or randomized per config) and signals the Realtime Engine when a new player goes on the block.

### Bid Engine
Owns the single highest-risk operation in the system (Phase 1 §3.5): validates and commits each bid inside a locked transaction, enforcing increment rules and ordering. Delegates purse-sufficiency checks to the Budget Engine rather than duplicating that logic — the Bid Engine asks "can this team afford this bid," it doesn't compute purse math itself.

### Budget Engine
Owns all purse arithmetic: current remaining purse, reserved-minimum-for-future-slots calculation (Phase 1 §3.5), and the deduction that happens on a confirmed sale. Centralizing this means there is exactly one place that can introduce a budget bug, and exactly one place to unit-test exhaustively against edge cases (purse exactly exhausted, last required slot, etc.).

### Winner Engine
Owns sale finalization once the Auction Engine's timer expires (Phase 1 §3.6): determines the winning bid, calls the Budget Engine to deduct purse, persists the sale record, and signals "unsold" when no bids were placed. Kept separate from the Bid Engine because its trigger is time-based (timer expiry), not bid-event-based — different trigger, different responsibility.

### Realtime Engine
The translation layer between the other three engines' domain events and actual Socket.IO broadcasts (Phase 1 §7's "services emit domain events, a thin adapter translates to socket emits"). None of the other three engines import Socket.IO directly — they call `realtimeEngine.broadcast(event)`, which keeps them transport-agnostic and independently testable without a socket server running.

---

## 8. Socket Integration & Event Flow

| Event (client→server) | Auth required | Handler | Triggers |
|---|---|---|---|
| `auction:join` | Yes | Joins the caller's socket to the `auction:{id}` room | Sends full state snapshot ack |
| `bid:place` | Yes (Team Leader) | Bid Engine | Broadcasts `bid:accepted` or sends private `bid:rejected` ack |

| Event (server→client) | Scope | Payload |
|---|---|---|
| `auction:player-on-block` | Room | Current player, base price, timer duration |
| `bid:accepted` | Room | New current bid, bidding team, new timer remaining |
| `player:sold` | Room | Final price, winning team, updated purse |
| `player:unsold` | Room | Player id |
| `auction:ended` | Room | Final summary reference |
| `timer:sync` | Room (periodic) | Server-authoritative remaining time, correcting client drift |

All room joins re-validate auth/role server-side at connection time (a socket connection is not implicitly trusted just because the HTTP login succeeded earlier) — matches Phase 1 §3.3.

---

## 9. Dependency Injection

A manual composition root (`src/container.ts`), consistent with Phase 1 §2.5's "no DI framework" decision — TypeScript's interfaces give enough static safety that a runtime DI container (InversifyJS, tsyringe) would add ceremony without proportional benefit at this scale. One file constructs every repository, injects them into services, injects services into controllers, and exports the wired app — read top to bottom, it is the full dependency graph of the application.

---

## 10. Background Jobs & Cron

| Job | Schedule | Purpose |
|---|---|---|
| Stale-draft cleanup | Daily | Removes auction drafts abandoned for >30 days |
| Refresh-token garbage collection | Daily | Purges expired/rotated-out refresh token records |
| Auction auto-timeout | Event-driven (not cron) — a per-auction timer managed by the Auction Engine, backed by a Redis key with TTL as the durability mechanism in case the process restarts mid-countdown | Ensures a live auction with a crashed admin doesn't hang indefinitely |
| Analytics rollup *(future)* | Nightly | Pre-aggregates completed-auction stats for the future analytics dashboard (Phase 1 §5.3) |

---

## 11. Caching & Rate Limiting

- **Caching:** Redis caches hot auction state (current bid, current player, timer) exactly as specified in Phase 1 §2.8 — the repository layer for "current auction state" reads/writes Redis directly for these fields, falling back to Postgres only for the durable record.
- **Rate limiting:** Redis-backed sliding-window limiter, applied per-user per-route, tightest on `bid:place` (prevents a buggy/malicious client from spamming bids faster than a human could) and on auth endpoints (brute-force protection).

---

## 12. Security

- **Password hashing:** bcrypt (or argon2id), cost factor tuned to ~250ms hash time on production hardware — slow enough to resist brute force, fast enough not to bottleneck login.
- **JWT refresh tokens:** rotation + theft detection per §4.
- **File upload strategy:** player/team photo uploads go to object storage (e.g., S3-compatible), never the application server's local disk (which wouldn't survive a horizontally-scaled, stateless server restart — Phase 1 §2.6). Uploads are validated server-side for MIME type and size before a signed upload URL is issued; the server never proxies raw file bytes through itself for large files.
- **Input sanitization:** Zod validation (§2) is the first line; Prisma's parameterized queries eliminate SQL injection by construction (no raw string-concatenated SQL anywhere in the codebase, enforced by lint rule).
- **CORS:** explicit allow-list of frontend origins from config (§14), never a wildcard in production.

---

## 13. Logging & Monitoring

- **Structured logging** (JSON, via a library like Pino): every log line includes request id, user id (if authenticated), and auction id (if applicable), so a single live auction's logs can be filtered and traced across the whole request/event lifecycle — critical for debugging a live event after the fact.
- **Monitoring:** application metrics (request latency, socket connection count, active auction count, bid-processing latency) exported to a metrics backend (Prometheus-compatible). Bid-processing latency is the single most important metric, since Phase 1's perceived-performance goal (§9.5) depends on it staying low under concurrent load.
- **Health checks:** `/health` (liveness — process is up) and `/health/ready` (readiness — DB and Redis connections are actually reachable), used by the load balancer (Phase 1 §10.2) to route traffic only to instances that can actually serve requests, and by the orchestrator to know when to restart a stuck instance.

---

## 14. Configuration & Environment Variables

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Postgres connection string (Prisma) |
| `REDIS_URL` | Redis connection string |
| `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` | Token signing secrets, distinct so a leaked access-token secret doesn't compromise refresh tokens |
| `JWT_ACCESS_TTL` / `JWT_REFRESH_TTL` | Token lifetimes |
| `CORS_ALLOWED_ORIGINS` | Comma-separated allow-list |
| `FILE_STORAGE_BUCKET` / credentials | Object storage config |
| `RATE_LIMIT_*` | Per-route limit thresholds |
| `NODE_ENV` | dev/staging/production — gates verbose error responses, log verbosity |

All sourced from `config/` at boot, validated against a Zod schema at startup (the app refuses to boot with a missing/malformed required env var, rather than failing confusingly at first use) — matches Phase 1 §11.4.

---

## 15. Testing Strategy

Identical structure to Phase 1 §2.9, with TypeScript-specific notes: interfaces make mock repository creation in unit tests type-checked (a mock that doesn't satisfy the repository interface fails to compile, not just fails at runtime), which catches a class of test-rot bugs (mock drifts out of sync with the real interface) at build time instead of in CI.

---

## 16. Performance Optimization & Future Scalability

Performance and scaling decisions are inherited directly from Phase 1 §9–§10 (Redis hot-path caching, stateless horizontally-scaled servers, Postgres read replicas, Socket.IO Redis adapter) — this backend implementation is exactly what those sections were designed around, not a new set of decisions.

### Microservices Migration Path
The `engines/` folder (§1, §7) is the most natural future extraction boundary: the Bid + Budget + Winner engines together form a cohesive "auction transaction service" that could become its own deployable unit if bidding load ever needs to scale independently of, e.g., the admin/auth surface — consistent with Phase 1 §10.4's "extract a feature folder, don't redesign" principle.

---

## 17. REST API Endpoint Catalog

All routes prefixed `/api/v1`. Auth column: `Public` / `Auth` (any logged-in user) / `Admin` / `Leader` (team leader, scoped to their own team) / `Self` (any logged-in user acting on their own resource).

### Auth

| Method | Route | Purpose | Auth | Validation | Response | Errors |
|---|---|---|---|---|---|---|
| POST | `/auth/register` | Create a user account | Public | email, password (min length/complexity), name | `201` user (no password) + tokens | 400 invalid input, 409 email taken |
| POST | `/auth/login` | Authenticate | Public | email, password | `200` user + access token (refresh as cookie) | 400 invalid input, 401 bad credentials |
| POST | `/auth/refresh` | Rotate tokens | Public (cookie-based) | refresh cookie present | `200` new access token (+ rotated cookie) | 401 invalid/expired/reused refresh token |
| POST | `/auth/logout` | Invalidate refresh token | Auth | — | `204` | 401 |
| GET | `/auth/me` | Get current user | Auth | — | `200` user profile | 401 |

### Auctions

| Method | Route | Purpose | Auth | Validation | Response | Errors |
|---|---|---|---|---|---|---|
| POST | `/auctions` | Create draft auction | Admin | name, sport ruleset | `201` auction (draft) | 400, 401, 403 |
| GET | `/auctions` | List own auctions | Admin | pagination params | `200` paginated list | 401, 403 |
| GET | `/auctions/:id` | Get auction detail | Admin (owner) / Leader, Viewer (if joined) | — | `200` auction | 401, 403, 404 |
| PATCH | `/auctions/:id` | Update draft config | Admin (owner) | partial auction schema | `200` updated auction | 400, 403 (not owner or not draft), 404 |
| POST | `/auctions/:id/publish` | draft → ready, generates join code | Admin (owner) | full config validity check | `200` auction + join code | 403, 404, 409 (incomplete config) |
| POST | `/auctions/:id/start` | ready → live | Admin (owner) | — | `200` auction | 403, 404, 409 (wrong status) |
| POST | `/auctions/:id/pause` | live → paused | Admin (owner) | — | `200` auction | 403, 404, 409 |
| POST | `/auctions/:id/end` | → completed | Admin (owner) | — | `200` final summary | 403, 404, 409 |
| POST | `/auctions/join` | Join by code | Auth | join code | `200` auction id + role assignment | 401, 404 invalid code, 409 already ended |
| GET | `/auctions/:id/snapshot` | Full current-state snapshot | Auth (joined participant) | — | `200` full live state | 401, 403, 404 |
| GET | `/auctions/:id/results` | Final results | Auth (joined) / Public (if public-results enabled) | — | `200` results summary | 404, 409 (not completed) |

### Teams

| Method | Route | Purpose | Auth | Validation | Response | Errors |
|---|---|---|---|---|---|---|
| POST | `/auctions/:id/teams` | Add team | Admin (owner) | name, starting purse | `201` team | 400, 403, 409 (duplicate name) |
| GET | `/auctions/:id/teams` | List teams | Auth (joined) | — | `200` list | 401, 403, 404 |
| PATCH | `/teams/:teamId` | Update team | Admin (owner) | partial schema | `200` team | 400, 403, 404 |
| POST | `/teams/:teamId/assign-leader` | Assign a user as leader | Admin (owner) | userId | `200` team | 403, 404, 409 (already assigned) |
| DELETE | `/teams/:teamId` | Remove team | Admin (owner) | — | `204` | 403, 404, 409 (auction already live) |

### Players

| Method | Route | Purpose | Auth | Validation | Response | Errors |
|---|---|---|---|---|---|---|
| POST | `/auctions/:id/players` | Add player | Admin (owner) | name, base price | `201` player | 400, 403, 409 (auction live) |
| POST | `/auctions/:id/players/bulk-import` | CSV import | Admin (owner) | file MIME/size, row-level schema validation | `200` import summary (success/error rows) | 400, 403, 413 (too large) |
| GET | `/auctions/:id/players` | List pool (paginated) | Auth (joined) | pagination, filters | `200` paginated list | 401, 403, 404 |
| PATCH | `/players/:playerId` | Update player | Admin (owner) | partial schema | `200` player | 400, 403, 404, 409 (already sold) |
| DELETE | `/players/:playerId` | Remove player | Admin (owner) | — | `204` | 403, 404, 409 (already sold) |

### Bids & Admin Overrides

| Method | Route | Purpose | Auth | Validation | Response | Errors |
|---|---|---|---|---|---|---|
| GET | `/auctions/:id/bids` | Bid history (paginated, cursor-based) | Auth (joined) | cursor params | `200` paginated bid log | 401, 403, 404 |
| POST | `/auctions/:id/players/:playerId/override-sold` | Manual dispute-resolution sale | Admin (owner) | winning teamId, final price, reason (required, logged to audit trail) | `200` updated player + audit entry | 400, 403, 404, 409 |
| POST | `/auctions/:id/players/:playerId/mark-unsold` | Manual mark unsold | Admin (owner) | reason | `200` updated player | 403, 404, 409 |

### Health

| Method | Route | Purpose | Auth | Validation | Response | Errors |
|---|---|---|---|---|---|---|
| GET | `/health` | Liveness probe | Public | — | `200` `{status: "ok"}` | — |
| GET | `/health/ready` | Readiness probe (DB + Redis reachable) | Public | — | `200` / `503` | 503 if a dependency is unreachable |

---

*End of Phase 3 Backend Architecture Document.*
