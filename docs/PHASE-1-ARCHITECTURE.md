# AuctionZone — Phase 1 Software Architecture

**Document status:** Architecture baseline (pre-implementation)
**Audience:** Senior engineers, tech leads, future maintainers
**Scope:** Full-system architecture for a real-time cricket auction platform

This document is the single source of truth for *how* AuctionZone is built and *why* every structural decision was made. It precedes any implementation. Every section explains the reasoning behind the decision, not just the decision itself, so that engineers joining later can extend the system without violating its design intent.

---

## 1. Product Vision

### 1.1 Purpose

AuctionZone exists to digitize and run live, real-time player auctions for cricket tournaments the way IPL-style auctions work — but self-serve, for colleges, universities, IEEE Student Branches, corporate sports leagues, and community tournaments that do not have the budget or technical staff to build this themselves.

The product replaces what is currently done with a spreadsheet projected on a screen, a person manually shouting bid increments, and a WhatsApp group for "who won which player." That manual process does not scale past a handful of teams, has no audit trail, is error-prone on money/budget tracking, and gives remote participants (team leaders not physically present) no way to participate.

### 1.2 Target Users

| User segment | Description | Why they need this |
|---|---|---|
| Tournament organizing committees | Students/staff running an annual sports fest (e.g., IEEE SB cricket auction) | Need a credible, repeatable, low-effort way to run an auction without building software |
| Team owners / Team leaders | Captains or designated bidders representing a team with a fixed purse | Need real-time bidding from their own device, with live purse tracking |
| Spectators / Viewers | Other students, players waiting to be auctioned, family/friends | Want a live, spectator-friendly view of the auction without being able to interfere |
| Players being auctioned | Individuals registered as auction pool entries | Indirectly served — they need accurate, fast results of who they were bought by and for how much |

### 1.3 Problem Statement

Running a live auction today is **synchronous, manual, and unauditable**:

1. **Single point of failure** — one person manages a spreadsheet; if they make an arithmetic mistake (e.g., a team's remaining purse), there's no automatic enforcement, and disputes happen live in front of a crowd.
2. **No remote participation** — team leaders must be physically present to raise a hand/paddle; the platform must instead let any authorized leader bid from a phone or laptop.
3. **No real-time transparency** — spectators and other teams cannot see live purse balances, current bid, or auction history without someone manually announcing it.
4. **No persistence or audit trail** — once the event ends, there's no structured record of what was sold, for how much, to whom, in what order — which matters for re-runs, sponsor reporting, and dispute resolution.
5. **No reusability** — every event starts from a blank spreadsheet; there is no way to reuse a tournament's configuration (teams, purse rules, player pool) across seasons.

### 1.4 Business Goals

- **G1 — Reliability under live, high-stakes conditions.** An auction is a live event with an audience; the system cannot lag, double-count a bid, or crash mid-auction. This goal drives almost every architectural decision in this document (transactional bid integrity, horizontal scalability, graceful degradation).
- **G2 — Zero-setup-cost adoption.** A college fest organizer with no engineering background should be able to configure an auction (teams, purse, player pool, rules) through an admin UI in under 30 minutes.
- **G3 — Trust through transparency.** Every bid, sale, and purse deduction must be visible and traceable in real time to every connected participant, removing the "trust the spreadsheet operator" problem.
- **G4 — Platform reusability across organizations.** One codebase, many tenants — an IEEE SB and a college sports committee should both be able to run independent, isolated auctions on the same platform without interfering with each other.
- **G5 — Path to monetization.** Although Phase 1 is free/community-oriented, the architecture must not preclude future paid tiers (more concurrent auctions, custom branding, analytics) — meaning multi-tenancy and feature-gating must be possible without a rewrite.

### 1.5 Future Scope

Explicitly out of scope for Phase 1, but the architecture must not block these later:

- Multi-sport support (football, kabaddi, esports drafts) by generalizing "player" into a generic "auctionable entity."
- Mobile native apps (the API/socket layer must be client-agnostic, not web-only).
- Payment integration for paid tournament tiers.
- AI-assisted auction insights (suggested base price, spending pattern analytics).
- Public auction marketplace/directory where anyone can discover and spectate ongoing public auctions.
- Super Admin platform-level controls (cross-organization moderation, billing, abuse prevention).

---

## 2. System Architecture

### 2.1 Architectural Style: Layered + Feature-Based Hybrid

AuctionZone uses a **hybrid architecture**: features are organized **vertically** (by domain — `auction`, `bidding`, `team`, `player`, `auth`), and within each feature, code is organized **horizontally** into layers (controller → service → repository). This is deliberate, not a compromise:

- **Pure layered architecture** (folders named `controllers/`, `services/`, `models/` at the top level, with every feature's files interleaved inside them) scales badly past ~15-20 endpoints. To understand "bidding," an engineer has to jump between four unrelated top-level folders. This is the #1 cause of onboarding friction in mid-size Node codebases.
- **Pure feature-based architecture** (no internal layering, everything for a feature dumped in one folder/file) scales badly the other way — it encourages business logic leaking into HTTP handlers and database calls leaking into business logic, because there's no enforced seam.

The hybrid gives us: **"find code by feature, but understand responsibility by layer."** An engineer working on bidding goes straight to `features/bidding/`, and inside that folder the layering tells them exactly where a rule belongs.

### 2.2 Layers, Bottom to Top

| Layer | Responsibility | Must NOT do |
|---|---|---|
| **Repository** | Pure data access — CRUD against the database/cache, query construction. One repository per aggregate (e.g., `auction.repository`, `bid.repository`). | Contain business rules (e.g., "is this bid valid"), call other repositories, know about HTTP. |
| **Service** | Business logic and orchestration — "can this user place this bid," "deduct purse and mark player sold atomically," cross-repository coordination, emitting domain events. | Know about `req`/`res`, format HTTP responses, import Express. |
| **Controller** | HTTP/Socket entry point — parse and validate input shape, call the service, map service result/errors to an HTTP status or socket ack. | Contain business logic, talk to the database directly. |
| **Route** | Wires URL/method/socket-event to controller + middleware (auth, validation, rate limiting). | Contain any logic beyond wiring. |

This is a strict dependency rule: **Controller → Service → Repository → Database**, never the reverse, and never skipping a layer (a controller never calls a repository directly). This rule is what makes the codebase testable (services can be unit tested with mocked repositories) and what makes the database swappable in principle without touching business logic.

### 2.3 Repository Pattern — Why

The repository pattern abstracts persistence behind an interface so that:

1. **Services are testable without a real database.** Unit tests inject an in-memory/mock repository, so business logic (e.g., "purse must not go negative," "bid must exceed current bid by at least the increment") is tested in milliseconds, not against a live Postgres instance.
2. **The data layer can evolve independently.** If we later move hot auction-state reads from Postgres to Redis for performance (see §9), only the repository implementation changes — services and controllers are untouched.
3. **Query logic is centralized and reviewable.** Without this pattern, the same "get active auction with current bid" query tends to get copy-pasted and subtly diverge across the codebase. One repository method, one source of truth.

### 2.4 Service Layer — Why

The service layer is where AuctionZone's actual value lives: auction rules, purse math, concurrency-safe bid resolution, role enforcement. Centralizing this in services (rather than controllers or database triggers) means:

- Business rules are expressed in plain, testable JavaScript, not scattered across SQL triggers (hard to test, hard to version) or HTTP handlers (hard to reuse — e.g., the same "place bid" logic is needed by both the REST fallback endpoint and the Socket.IO event handler).
- Cross-cutting orchestration (e.g., "place bid" touches `bid`, `auction`, and `team` data, then emits a socket event, then may trigger a "going once/twice" timer) has one obvious home.

### 2.5 Dependency Injection — Why

Services receive their repository (and other service) dependencies through constructor/factory injection rather than importing singletons directly (`import db from './db'`). Reasoning:

- **Testability** is the primary driver again — a test can construct `BiddingService` with a fake `BidRepository` and `AuctionRepository` with zero mocking-framework gymnastics.
- **Explicit dependency graphs.** Reading a service's constructor tells you everything it depends on, which is valuable in a domain (financial-style transactions) where hidden coupling is dangerous.
- We do **not** use a heavyweight DI framework (e.g., InversifyJS). For a Node.js service of this size, a lightweight manual composition root (one file that wires up repositories → services → controllers at startup) gives 90% of the benefit with none of the decorator/reflection complexity or learning curve. This is a deliberate "boring technology" choice — DI containers are justified at a scale AuctionZone is not yet at, and can be introduced later without restructuring the layers themselves.

### 2.6 Scalability

Scalability is addressed at three levels, expanded fully in §10:

1. **Stateless application servers** — no auction state is held in process memory beyond a short-lived in-memory cache that is rebuildable from Redis/DB. This means any server instance can handle any request, which is the precondition for horizontal scaling and load balancing.
2. **Redis as the real-time source of truth for "hot" auction state** (current bid, current player, timer), with PostgreSQL as the durable system of record. Reasoning detailed in §2.8.
3. **Socket.IO with the Redis adapter**, so real-time events broadcast correctly across multiple server instances, not just within one process. Without this, a team leader connected to server A would never see a bid placed by a leader connected to server B — a correctness bug, not just a performance one, the moment we run more than one instance.

### 2.7 Maintainability & Code Reusability

- **Maintainability** comes from the strict layering (§2.2): a bug in "purse calculation" has exactly one place it can live (the relevant service), not three.
- **Reusability** is achieved through:
  - Shared **validation schemas** (see §6.3) used by both REST controllers and Socket.IO event handlers, so "what is a valid bid payload" is defined once.
  - Shared **utility and constants modules** (bid increment rules, role-permission maps) imported by both frontend and backend where applicable, eliminating drift between client-side optimistic validation and server-side authoritative validation.
  - **Custom hooks** on the frontend (e.g., `useAuctionSocket`, `useBidState`) that encapsulate a feature's client-side logic so multiple screens (admin view, team-leader view, spectator view) reuse the same data layer with different presentational components.

### 2.8 Database Choice: PostgreSQL (primary) + Redis (real-time/cache layer)

This is one of the most consequential decisions in this document, so it is justified explicitly.

**Why not a single NoSQL document store (e.g., MongoDB) for everything?**
Bidding is fundamentally a **financial-integrity problem**: a bid must atomically check "is this bid higher than the current bid AND does the bidding team have enough remaining purse," then commit. Multiple team leaders can submit a bid within milliseconds of each other. This needs **ACID transactions with row-level locking**, which relational databases provide natively and which document databases historically make harder to reason about correctly across multiple related documents (team purse, auction state, bid history) without application-level compensating logic. Given that money/budget correctness is non-negotiable for trust (Business Goal G3), we choose the database model that makes correctness the *default*, not something we have to engineer around.

**Why PostgreSQL specifically (over MySQL)?** Mature support for advisory locks and `SELECT ... FOR UPDATE` row locking (critical for serializing concurrent bids on the same auction), strong JSONB support for the genuinely semi-structured parts of the domain (e.g., flexible per-tournament rule configuration), and best-in-class support from the Node ecosystem (Prisma/Knex).

**Why Redis alongside it, not instead of it?**
A live auction has a "hot path" — the current bid, current player on the block, countdown timer — that is read and updated extremely frequently (every connected client polls/receives this on every bid) but only matters while the auction is live. Hitting PostgreSQL for every single read of "what's the current bid" under thousands of concurrent viewers is wasteful and adds latency exactly where latency is most visible to users. Redis serves this hot, ephemeral state with sub-millisecond reads, while PostgreSQL remains the durable record that survives restarts and is the source of truth for anything that must be auditable after the auction ends (final sale price, full bid history). Redis additionally provides:
- **Pub/Sub backing for Socket.IO's adapter**, enabling multi-server real-time broadcast (§2.6, §10).
- **Distributed locks** (via `SET NX` or Redlock) to guarantee only one bid "wins" the race when two leaders bid in the same millisecond, before the result is persisted to Postgres.
- **Rate limiting** counters for abuse prevention on bid submission endpoints.

The rule of thumb embedded in this design: **Postgres is truth, Redis is speed.** Anything that must survive a server restart or be audited later lives in Postgres; anything that exists only to make the live experience fast and consistent across servers lives in Redis and is treated as rebuildable/disposable.

### 2.9 Testing Strategy

Testing is structured to mirror the layers, so each layer is tested at the cheapest level that gives confidence:

| Layer | Test type | What it verifies |
|---|---|---|
| Service | Unit tests (mocked repositories) | Business rules: bid validation, purse math, role permission checks, edge cases (last player, tied bids, purse exactly exhausted) |
| Repository | Integration tests (real test database, transactional rollback per test) | Queries return correct shape, constraints are enforced, transactions actually roll back on failure |
| Controller / Routes | Integration tests (supertest-style, in-memory app instance) | Correct status codes, correct error mapping, auth/role middleware actually blocks unauthorized requests |
| Socket event handlers | Integration tests using a real Socket.IO client/server pair in-test | Events are broadcast to the right rooms (auction-scoped), not leaked across auctions |
| Frontend components/hooks | Unit tests (component logic, hook state transitions) | UI reacts correctly to state changes, optimistic updates roll back correctly on server rejection |
| End-to-end | A small number of critical-path E2E tests (login → create auction → join → place bid → player sold) | The system works as a whole for the one flow that must never break |

The explicit principle: **most tests should be service-layer unit tests** because they're fast, cheap, and test the part of the system with the highest business risk (money/state correctness). E2E tests are kept few and focused on the critical path only, because they're slow and brittle — they exist as a smoke test, not as the primary safety net.

---

## 3. Application Flow

Each flow below is described as a sequence of system-level steps, including failure/edge handling, because the live nature of auctions means edge cases (disconnects, simultaneous bids, timer expiry) are not optional considerations.

### 3.1 Login Flow

1. User submits credentials (or OAuth, if enabled later) to the auth endpoint.
2. Backend verifies credentials against the `User` table (password hash comparison; never plaintext).
3. On success, backend issues a short-lived **access token (JWT)** and a long-lived **refresh token** (httpOnly, secure cookie). Reasoning: short-lived access tokens limit the blast radius of a leaked token; refresh tokens stored httpOnly are inaccessible to XSS.
4. Frontend stores the access token in memory (not localStorage, to reduce XSS token-theft risk) and uses the refresh token cookie silently to renew it.
5. User's role (Admin, Team Leader, Viewer) and organization/tenant context are embedded as JWT claims, so every subsequent request/socket connection carries authorization context without an extra database round-trip per request.
6. Failure path: invalid credentials return a generic "invalid email or password" (never reveal which field was wrong, to avoid user enumeration).

### 3.2 Auction Creation Flow

1. An Admin (organizer) creates an **Auction** entity: name, sport ruleset, list of teams with starting purse, player pool (uploaded or manually entered), bid increment rules, and timer-per-player configuration.
2. This is a multi-step wizard on the frontend (not one giant form) because the data is naturally staged — teams, then players, then rules — and partial progress should be saveable as a **draft** auction. Drafts are stored exactly like live auctions but with a `status = draft` flag, so no separate data model is needed.
3. On final confirmation, the backend validates referential integrity (every player has a base price, every team's purse is a positive number, no duplicate player/team names within the auction) and transitions `status` to `ready`.
4. The system generates a unique, shareable **join code/link** for team leaders and viewers, scoped to that specific auction.

### 3.3 Join Auction Flow

1. A Team Leader or Viewer opens the join link or enters the join code.
2. If unauthenticated, they're routed through login/registration first, then redirected back to the join flow (preserving the join code through the redirect, e.g., via query param or session storage).
3. Backend validates: does this auction exist, is it still joinable (not yet ended), and — for Team Leaders specifically — has this user been pre-assigned to a team by the Admin, or is self-assignment to an unclaimed team allowed (a configurable auction rule)?
4. On success, the user is added to the auction's participant list and a Socket.IO connection is established, joining a **room scoped to that auction ID** (critical: rooms isolate broadcast traffic so Auction A's bids never reach Auction B's clients — see §7).
5. The client receives a full **state snapshot** (current player on the block, current bid, all team purses, sold players so far) via REST on initial load, then switches to incremental Socket.IO updates. This snapshot-then-stream pattern avoids the "client joined mid-auction and has no idea what's happening" problem.

### 3.4 Live Auction Flow

1. Admin starts the auction; backend transitions `status` to `live` and selects the first player from the pool (sequential or randomized order, per configuration).
2. Backend broadcasts an `auction:player-on-block` event to the auction room with the player's details and the base price as the starting bid.
3. A server-authoritative countdown timer begins (see §3.5 rationale for why the timer lives on the server, not the client).
4. The flow loops: player on block → bidding window → sold/unsold → next player, until the pool is exhausted or the Admin manually ends the auction.

### 3.5 Bidding Flow

This is the highest-risk flow in the system and is designed around one principle: **the server is the only authority on whether a bid is valid; the client only ever sees optimistic predictions of server truth.**

1. A Team Leader's client emits a `bid:place` socket event with their proposed bid amount (or simply "I bid the next increment," depending on UI design — incremental bidding reduces fat-finger risk and is the default).
2. The client **optimistically** renders the bid as if accepted (instant feedback — see §9.5), while the real request is in flight.
3. Server receives the event and, inside a single database transaction with row-level locking on the auction's current-bid record:
   a. Re-validates the bidder's role and team assignment (never trust client-asserted identity beyond the JWT).
   b. Confirms the bid amount is valid against current bid + minimum increment rules.
   c. Confirms the team's remaining purse can cover this bid (factoring in a reserved minimum purse for remaining required squad slots, if that tournament rule is enabled — a common cricket-auction rule: a team must keep enough purse to fill its minimum squad size).
   d. If valid: updates the current-bid record, resets the countdown timer, and commits.
   e. If invalid: rejects without mutating state.
4. On commit, the server broadcasts `bid:accepted` with the new current bid and bidding team to the entire auction room — this is what makes it feel "live" to everyone, not just the bidder.
5. On rejection, the server sends a private ack/error back to the originating client only, which rolls back its optimistic UI state and shows the reason (e.g., "insufficient purse," "bid already exceeded by another team").
6. **Concurrency edge case — two leaders bid within the same millisecond:** because step 3 is a single locked transaction, requests are serialized at the database (or Redis distributed lock, for the hot-path-only implementation) — the first to acquire the lock wins, the second is evaluated against the now-updated current bid and likely rejected as "bid too low," which is the correct and fair outcome (first valid bid wins, just like a real auctioneer can only acknowledge one raised paddle at a time).
7. **Why the timer is server-authoritative, not client-side:** if each client ran its own countdown, clock drift and network latency would mean different users see the timer expire at different real-world moments, and a malicious/buggy client could simply never expire its own timer. The server owns the single countdown; clients only render a countdown that's periodically synced to the server's remaining time.

### 3.6 Player Sold Flow

1. When the server-side timer reaches zero with at least one valid bid placed, the server finalizes the sale inside another transaction: marks the player `sold`, deducts the final bid amount from the winning team's purse, appends an immutable `BidHistory`/`Sale` record, and clears the "current bid" hot state.
2. Server broadcasts `player:sold` with the final result to the room — this is the moment the UI shows the "SOLD" animation/banner.
3. If the timer expires with **zero bids**, the player is marked `unsold` (not sold, not deleted) and, per configurable tournament rules, may re-enter the pool for a later "unsold players" round.
4. The server then automatically advances to the next player in the pool after a short configurable pause (giving spectators time to register the result before the next player appears).

### 3.7 Auction Ending Flow

1. The auction ends either when the player pool is exhausted or the Admin manually ends it early.
2. Backend transitions `status` to `completed`, which is a **terminal, immutable state** — no further bids, purse changes, or player reassignments are permitted against a completed auction (enforced at the service layer, not just the UI, since the API must never trust the client to "just not click bid").
3. A final summary is generated and persisted: every team's final roster and remaining purse, every sale with price and timestamp, total spend per team — this becomes the permanent auditable record (Business Goal G3).
4. The room is notified via `auction:ended`; clients transition to a read-only "results" view. Socket connections for that room are not forcibly closed (spectators may want to keep browsing results live), but no further state-mutating events are accepted by the server for that auction ID.

---

## 4. User Roles

Role enforcement happens **in two places redundantly by design**: the frontend hides/disables UI a user shouldn't use (for UX, not security), and the backend service layer re-checks permission on every single state-mutating action (this is the actual security boundary). The frontend check existing without the backend check would be a vulnerability; the backend check existing without the frontend check would just be a worse UX. Both are required.

| Role | Can do | Cannot do | Reasoning |
|---|---|---|---|
| **Admin** (auction organizer) | Create/configure/start/pause/end an auction; assign team leaders to teams; manually mark a player sold/unsold in dispute scenarios (override); view all data | Place bids as a team (conflict of interest — an Admin is the neutral auctioneer, not a participant) | The Admin is the auctioneer role; their power is administrative/event-control, not participatory, mirroring how a real auction's auctioneer never bids |
| **Team Leader** | Place bids on behalf of their assigned team only; view their own team's live purse and roster in detail | Place bids for a team they aren't assigned to; modify auction configuration; see other teams' detailed internal notes (if such a feature exists later) | A Team Leader's authority is scoped to exactly one team per auction — this scoping is enforced server-side on every bid by checking `team.leaderId === requestingUser.id` (or a leader-team mapping table, since one user could theoretically lead multiple teams across different auctions) |
| **Viewer** | Join an auction, watch all public live state (current bid, sold players, leaderboard) in real time | Place bids, modify configuration, see any non-public data | Viewers are read-only by definition — at the API layer this means viewer-authenticated sockets are simply never wired to bid-related event handlers, not just "denied" after the fact |
| **Super Admin** *(future)* | Cross-organization/tenant administration: suspend abusive auctions, manage platform-level billing/feature flags, impersonate-for-support with audit logging | Bypass an individual auction's domain rules without an explicit, logged override action | Reserved for the multi-tenant SaaS phase (§1.5, §10); the role model and permission-check seam in the service layer is designed now (a single `can(user, action, resource)` authorization function) so adding Super Admin later is an additive change, not a refactor |

---

## 5. Complete Feature List

### 5.1 Core Features (Phase 1 — must exist for the product to function at all)

- Authentication (register/login/logout, session refresh)
- Auction creation wizard (teams, purse, player pool, rules)
- Join-by-code/link
- Role-based access (Admin / Team Leader / Viewer)
- Live bidding with server-authoritative timer and bid validation
- Real-time broadcast of bid state, sold/unsold results, purse balances
- Auction results summary (final rosters, spend per team)
- Basic auction history (list of past auctions an Admin has created)

### 5.2 Advanced Features (Phase 1.5 — strongly expected, shortly after launch)

- "Unsold players" re-auction round
- Configurable purse-reserve-for-minimum-squad rule enforcement
- Manual Admin override/dispute resolution tooling (with an audit log entry explaining why)
- Bulk player pool import (CSV upload) with validation feedback
- Spectator-only public results page (shareable link, no login required, read-only)
- Reconnection handling — a Team Leader who loses connection mid-bid-window can rejoin and see accurate current state, not a stale snapshot

### 5.3 Future Features (Phase 2+)

- Multi-tenant organization accounts with their own branding (logo/colors on the live auction screen)
- Analytics dashboard (spend trends, most-contested players, auction duration stats)
- Multi-sport generalization beyond cricket
- Notification system (email/push when "your team is about to run out of time to bid" or "auction starting soon")
- Public auction directory/marketplace for discoverability

### 5.4 Nice-to-have Features (opportunistic, no committed timeline)

- Themeable/customizable live auction screen for projector display at physical events
- Auction replay/timeline scrubber (watch how an auction unfolded after the fact)
- Leaderboard gamification across a season of multiple auctions
- AI-suggested base price for players based on historical data

---

## 6. Folder Structure

The structure below reflects the layered + feature-based hybrid from §2.1, applied consistently across frontend and backend so an engineer's mental model transfers between the two.

### 6.1 Backend (`/server`)

```
server/
  src/
    config/         → environment-driven configuration (DB connection, Redis connection, JWT secrets, CORS origins). Exists as its own folder so configuration is never inlined ad-hoc across the codebase — one place to see every external dependency the app needs to boot.
    constants/       → fixed enums and business-rule constants (roles, auction statuses, default bid increments). Centralizing these prevents magic strings like "admin" from being typed slightly differently in five files.
    middleware/      → Express middleware: auth (JWT verification), role-gating, request validation, rate limiting, centralized error handling. Exists separately from controllers because middleware is cross-cutting — it applies to many routes, not one feature.
    validation/      → schema definitions (e.g., Zod/Joi) describing the exact shape of every incoming request/socket payload. Kept separate from middleware because validation schemas are also imported directly by services/tests, not just wired into the HTTP pipeline.
    sockets/         → Socket.IO server setup: namespace/room management, the Redis adapter wiring, and per-feature socket event handler registration. Separated from REST controllers because the transport semantics (rooms, broadcast, acks) are different enough to deserve their own seam, even though they call into the same services.
    features/
      auth/          → controller, service, repository, routes for authentication
      auction/       → auction lifecycle (create, configure, start, end)
      bidding/       → the bid placement engine — the most heavily tested feature folder
      team/          → team and purse management
      player/        → player pool management
      (each feature folder internally follows: controller.js, service.js, repository.js, routes.js, possibly events.js for its socket handlers)
    services/        → cross-feature, infrastructure-adjacent services that don't belong to one domain feature (e.g., email service, Redis lock service). Distinguished from `features/*/service.js`, which is domain logic; this is shared infrastructure logic.
    utils/           → small, pure, stateless helper functions (date formatting, currency formatting) with no business meaning of their own.
    db/              → database connection bootstrap, migration files, seed scripts.
  tests/             → mirrors src/ structure 1:1, so any file's test is found by predictable path, not searched for.
```

### 6.2 Frontend (`/client`)

```
client/
  src/
    assets/          → static images, icons, fonts. Kept out of feature folders because assets are frequently shared across features (logos, generic icons) and have a different build/optimization pipeline than code.
    components/      → shared, feature-agnostic UI primitives (Button, Modal, Table, Toast). A component graduates here only once it's used by 2+ features — premature sharing creates premature, wrong abstractions.
    features/
      auth/          → login/register screens + feature-local components
      auction-setup/ → the creation wizard
      live-auction/  → the core real-time bidding screen(s) for Admin/Team Leader/Viewer variants
      results/       → post-auction summary views
      (each feature folder contains its own components/, hooks/, and a services/ subfolder for its API calls)
    hooks/            → shared, cross-feature hooks (e.g., useAuth, useSocket connection lifecycle). Feature-specific hooks live inside their feature folder instead — same "graduate to shared once reused" rule as components.
    services/         → the API client layer — thin wrappers around fetch/axios per backend feature, and the Socket.IO client setup/event-subscription helpers. This is the one place that knows the backend's URL/contract, so the rest of the app never imports `fetch` directly.
    state/            → global state store(s) — see §8 for what belongs here vs. local component state.
    utils/            → pure helper functions (formatting, validation helpers shared with backend's schema shapes where practical).
    constants/        → mirrors backend constants where the frontend needs the same enums (roles, statuses) — kept in sync deliberately, ideally generated from a single shared source (§6.3) rather than hand-duplicated.
    routes/ (or pages/) → route-level components, one per URL, composed from feature components.
```

### 6.3 Shared "Types" (Shared Contracts)

Since the project deliberately uses plain JavaScript/JSX (no TypeScript), "Shared Types" is reinterpreted as **shared runtime contracts**: a small shared package/folder containing the validation schemas (e.g., Zod) and constant enums that both frontend and backend import. This achieves the same goal TypeScript's shared `.d.ts` types would (one definition of "what does a Bid payload look like," "what are the valid Auction statuses"), but enforced at **runtime**, which is arguably more valuable here — the frontend's optimistic validation and the backend's authoritative validation literally cannot drift apart because they import the exact same schema object. This shared folder is the closest thing the project has to a contract layer between client and server, and is treated as the most carefully reviewed code in the repo, since a mistake there silently affects both sides at once.

### 6.4 Why each remaining named folder exists

- **Utilities** — isolate pure, dependency-free logic so it's trivially unit-testable and reusable without dragging in framework code.
- **Hooks** (frontend) — the React-idiomatic way to package "stateful logic + side effects" for reuse across components, keeping components themselves focused on rendering.
- **Services** — the explicit boundary between "this app" and "the outside world" (API, sockets, third-party integrations), so outside-world concerns never leak directly into UI or domain logic.
- **Config** — single source of truth for environment-dependent values, preventing `process.env.X` lookups scattered across the codebase (each one a future bug if the env var is renamed).
- **Middleware** — cross-cutting backend concerns that apply across many routes; separating these from per-feature code prevents duplicating auth/validation wiring in every controller.
- **Validation** — the explicit, reviewable definition of "what input is acceptable," decoupled from where it's enforced (middleware) so it can also be reused in services/tests/shared contracts.
- **Constants** — eliminates magic strings/numbers, which in a domain with statuses (`draft/ready/live/completed`) and roles (`admin/leader/viewer`) is a common source of silent bugs (a typo'd string status that never matches any `switch` case).
- **Sockets** — real-time transport logic is architecturally distinct enough (rooms, broadcast, persistent connections, reconnection semantics) from REST request/response that it deserves its own folder rather than being bolted onto `routes/`.

---

## 7. Component Communication

| Path | Mechanism | Notes |
|---|---|---|
| **Frontend → Backend** | REST (HTTPS, JSON) for request/response operations: auth, auction CRUD, fetching initial state snapshots, historical data | REST is used wherever an operation is a discrete "do this once and get a result" — it's simpler to cache, retry, and reason about than forcing every interaction through sockets |
| **Backend → Database** | Connection-pooled queries via an ORM/query builder, wrapped in transactions for any multi-step write (see §3.5's bid transaction) | Connection pooling is mandatory at "thousands of concurrent users" scale — opening a new DB connection per request would exhaust the database's connection limit almost immediately |
| **Backend → Socket** | The service layer, after committing a state change, calls an internal "broadcast" function that emits to the relevant Socket.IO room | Services never import the Socket.IO server directly — they emit a **domain event**, and a thin event-to-socket-broadcast adapter (in `sockets/`) translates that into the actual `io.to(room).emit(...)` call. This indirection means business logic doesn't know or care that Socket.IO specifically is the transport, which matters if we ever add a second real-time transport (e.g., a future mobile push notification) |
| **Frontend → Socket** | Socket.IO client, connected once per session, joins/leaves auction-specific rooms as the user navigates | Encapsulated entirely inside the `services/socket` layer and exposed to components only through hooks (e.g., `useAuctionSocket(auctionId)`), so components never touch the raw socket instance |
| **Admin → Auction Engine** | Admin actions (start auction, force-advance player, manual override) go through the same REST/Socket → Controller → Service path as any other action, just gated by role middleware | There is no separate "Admin backdoor" code path — the **Auction Engine is just the `bidding`/`auction` services**, and Admin privilege is purely an authorization check layered on top of the same operations, which keeps there from being two parallel, divergent implementations of "advance to next player" |

---

## 8. State Management Strategy

State is deliberately not handled by one single global store for everything — different kinds of state have different lifetimes, different sources of truth, and different consistency requirements, so each is matched to the tool best suited for it.

| State type | Examples | Where it lives | Why |
|---|---|---|---|
| **Local state** | A form field's current value, whether a modal is open, hover state | Component-local (`useState`) | This state has no meaning outside the component instance and never needs to be shared — promoting it to global state would just add indirection with no benefit |
| **Global state** | Current logged-in user, current auction context (which auction the user is in), UI theme | A lightweight global store (e.g., Zustand or React Context, kept intentionally minimal) | Needed across many unrelated components (header, sidebar, every feature screen), but this is still client-only state — it does not need the complexity of a heavyweight state-management library |
| **Server state** | Auction configuration, player pool, historical results — anything fetched from REST and not changing every second | A server-state/cache library (e.g., TanStack Query) rather than manually copying fetch results into global state | Server state has fundamentally different needs than client state: caching, deduplication of in-flight requests, background refetch, loading/error states. Hand-rolling this with `useState`/`useEffect` is a well-known source of bugs (race conditions on rapid navigation, stale closures); a dedicated server-state library solves this once instead of per-feature |
| **Realtime state** | Current bid, current player on the block, live countdown timer, live purse balances | A dedicated realtime store/hook layer fed directly by Socket.IO events, deliberately kept **separate from the server-state cache** | This state changes multiple times per second during active bidding and is pushed, not pulled — forcing it through a request/response-oriented cache (TanStack Query) would fight the tool. Instead, socket events directly update a small, fast, auction-scoped store, and components subscribe only to the slice they render (to avoid re-rendering the entire screen on every tick) |
| **Form state** | The multi-step auction creation wizard's in-progress input | A form-management library (e.g., React Hook Form) scoped to that feature, with draft persistence to the backend (§3.2) for recoverability | Forms have their own concerns (field-level validation, dirty/touched tracking, multi-step navigation) that are a poor fit for either local `useState` (too much boilerplate at this complexity) or global state (form drafts have no business being globally accessible) |

The unifying principle: **state is owned by whichever layer is closest to its actual source of truth.** Server-fetched data is owned by the server-state cache, not duplicated into global state "just in case." Realtime data is owned by the socket layer. This avoids the classic bug class of "the same piece of data exists in two stores and they drift out of sync."

---

## 9. Performance Strategy

Performance matters most exactly when the most people are watching — the live bidding moment — so the strategies below are weighted toward that critical path.

### 9.1 Caching

- **Redis caching of hot auction state** (§2.8) avoids redundant database reads for data that's read far more often than it's written (every viewer polls/receives "current bid" constantly; it changes only on each new bid).
- **HTTP caching headers** on genuinely static/rarely-changing data (completed auction results, player pool images) so repeated views don't re-fetch unchanged data.
- **Client-side cache via the server-state library** (§8) deduplicates and reuses fetched data across components without redundant network calls.

### 9.2 Pagination

Any list that can grow unbounded — player pool, auction history, bid history within a long auction — is paginated (cursor-based, not offset-based, for the bid-history case specifically, since offset pagination degrades and can skip/duplicate rows under concurrent inserts, which bid history experiences constantly during a live auction).

### 9.3 Lazy Loading

Feature bundles are code-split at the route level (the auction-creation wizard's code is not downloaded by a Viewer who only ever watches auctions). Images (player photos, team logos) load lazily as they scroll into view, since a player pool can realistically include 100+ entries with photos.

### 9.4 Virtualization

Long lists — the player pool during setup, a large bid-history log, a long team roster — are rendered with list virtualization (only rendering the DOM nodes currently in/near the viewport). Without this, a 200-player pool would mean 200 fully-mounted DOM rows even though at most ~15 are visible, which measurably degrades scroll performance, especially on the lower-end mobile devices many student participants will be using.

### 9.5 Optimistic Updates

Covered in detail in §3.5: when a Team Leader places a bid, the UI updates immediately, before server confirmation, and rolls back only if the server rejects it. This is the single highest-leverage perceived-performance technique for this product, because the bidding interaction is the product's core moment, and even a network-round-trip's worth of perceived lag (100-300ms) at that moment feels laggy/unreliable to a user expecting an instant "raised paddle" feel. The rollback path is treated as equally important as the optimistic path in testing (§2.9), since a UI that "optimistically" shows incorrect accepted state and never corrects it is worse than no optimism at all.

### 9.6 Memoization

React component re-renders are controlled deliberately around the realtime store (§8): components subscribing to "current bid" re-render on every bid, but components showing, say, a different team's static roster must **not** re-render on every unrelated bid tick. This is achieved through selector-based subscriptions (a component subscribes to a narrow slice of the realtime store, not the whole object) combined with `memo`/`useMemo` at the boundaries where expensive computation or rendering would otherwise re-run unnecessarily. This is treated as a correctness-adjacent concern, not just a nice-to-have: an auction screen that re-renders its entire tree multiple times per second under load is the most likely place real-world performance complaints will originate, given thousands of concurrent viewers all receiving the same broadcast events simultaneously.

---

## 10. Future Scaling

### 10.1 Multiple Auctions (Concurrently)

Because every piece of realtime and persisted state is scoped by `auctionId` (room names, Redis keys, database foreign keys), running many auctions simultaneously is already a natural consequence of the data model, not a separate feature to build. The risk to manage is **noisy-neighbor isolation** — one extremely popular auction (thousands of viewers) must not degrade the experience of a small, simultaneous auction on the same infrastructure. This is addressed through room-scoped broadcast (§7) so traffic volume in one room never multicasts into another, and through the stateless-server design (§2.6) so load balancing distributes connection load evenly regardless of which auction a client belongs to.

### 10.2 Multiple Servers & Load Balancing

The application servers are stateless by design (§2.6), which is the prerequisite that makes everything in this subsection possible: a load balancer (e.g., a managed cloud load balancer or Nginx) distributes incoming HTTP and WebSocket-upgrade connections across N identical server instances using a standard algorithm (round-robin or least-connections). Sticky sessions are **not required for correctness** because the Socket.IO Redis adapter (§2.6, §2.8) ensures a broadcast from any server instance reaches clients connected to any other instance — though sticky sessions may still be used as a minor optimization to reduce cross-instance pub/sub chatter, this is an optimization, not a correctness dependency.

### 10.3 Horizontal Scaling

Both the application tier and the data tier are designed to scale horizontally independently:

- **Application tier** — add more stateless server instances behind the load balancer; this is the cheapest, most immediate scaling lever and handles increased concurrent-connection and request-handling load.
- **Data tier** — PostgreSQL scales horizontally primarily via **read replicas** (the heavy-read, light-write profile of "thousands of viewers reading auction state, far fewer writes from actual bids" fits this well) while writes remain on a single primary to preserve the transactional integrity §2.8 depends on. Redis scales via clustering/sharding if a single instance's throughput becomes the bottleneck, which is expected to happen only at a scale well beyond Phase 1's targets.

### 10.4 Microservices Migration Path

Phase 1 is deliberately a **well-modularized monolith**, not microservices, because at this scale microservices would add operational complexity (network calls replacing function calls, distributed transactions replacing database transactions, deployment/observability overhead) without a corresponding benefit yet. However, the feature-based folder structure (§2.1, §6.1) is the explicit preparation for a future split: each `features/*` folder already has a clean service-layer boundary and minimal cross-feature coupling, so if `bidding` ever needs to scale or deploy independently from, say, `auth`, extracting it into its own service means moving a folder and replacing its in-process repository calls to other features with HTTP/event calls — not a redesign. The architecture is "microservices-ready," deliberately deferring the actual split until there's a measured, specific reason (a feature with a genuinely different scaling profile or deployment cadence) rather than adopting the complexity speculatively.

---

## 11. Developer Experience

A platform that's reliable in production but painful to contribute to will accumulate technical debt and bugs over time as velocity-pressure pushes engineers around the guardrails. These practices exist to keep the guardrails easier to follow than to bypass.

### 11.1 Linting & Formatting

ESLint (with a React-hooks-aware ruleset, since incorrect hook usage is a common, easy-to-miss bug class) enforces code-quality and correctness rules; Prettier enforces formatting and is run automatically so formatting is never a topic of human code review discussion. Both run as a pre-commit hook (so violations are caught before they ever reach a PR) and again in CI (so a bypassed local hook can't silently merge).

### 11.2 Commit Convention

Conventional Commits (`feat:`, `fix:`, `refactor:`, `chore:`, `docs:`, `test:`) are required. This is not bureaucracy for its own sake — it directly enables automated changelog generation and makes `git log`/`git blame` archaeology meaningfully faster when debugging a regression months later ("which commit introduced this purse-calculation change" becomes a `git log --grep="fix.*purse"` away, not a manual scroll).

### 11.3 Documentation

This document (and its siblings, one per phase/major decision) lives in `/docs` as the architectural record. Inline code documentation is reserved for **why**, not **what** — JSDoc on exported service/repository functions describes non-obvious business rules (e.g., why a purse-reserve calculation subtracts a minimum-squad buffer), not restating the function name in prose. README files exist at the repository root and inside `client/`/`server/` for environment setup and local run instructions specifically, kept separate from this architectural documentation so a new contributor's "how do I run this" question and a tech lead's "why is it built this way" question don't compete for space in the same file.

### 11.4 Environment Variables

All configuration that differs between environments (database URLs, JWT secrets, Redis connection strings, CORS-allowed origins) is sourced exclusively from environment variables, never hardcoded, and never committed (an `.env.example` file documents every required variable with a placeholder, while the real `.env` is gitignored). This is both a security requirement (secrets must never enter version control) and a deployment-flexibility requirement (the same build artifact must be promotable across dev/staging/production environments without a code change).

### 11.5 Naming Convention

- Backend files: `feature.layer.js` (e.g., `bidding.service.js`, `auction.repository.js`) — the filename alone tells you both the domain and the architectural layer without opening it.
- React components: PascalCase matching the component name (`AuctionLobby.jsx`).
- Hooks: `useX` prefix, always.
- Database tables/columns: `snake_case`, consistent with PostgreSQL convention, translated to `camelCase` at the ORM boundary so JavaScript code never has to context-switch casing styles.
- Socket events: a consistent `domain:action` format (`bid:place`, `bid:accepted`, `auction:ended`) so the full set of real-time events is greppable and self-documenting as a de facto event catalog.

### 11.6 Testing (process, not just strategy)

Beyond the test types defined in §2.9, tests are a **merge requirement**, not a best-effort practice: CI fails the build on any failing test or coverage regression below an agreed threshold for the `services/` and `features/*/service.js` layers specifically (the highest-business-risk code), while UI/presentational coverage thresholds are kept more lenient, reflecting where bugs are most costly (a purse-calculation bug is a trust/financial problem; a misaligned button is not).

### 11.7 CI/CD

Every pull request triggers an automated pipeline: install → lint → unit tests → integration tests → build. Merges to the main branch trigger an automatic deployment to a staging environment; production deployment is a deliberate, manual-approval promotion step from a known-good staging build, never a direct push to production. This separation exists because AuctionZone's failure mode is uniquely visible — a bug shipped during a live, time-boxed event in front of an audience is far more damaging than the same bug shipped to a typical SaaS product's asynchronous users, so the extra manual gate before production is a deliberate trade of deployment speed for live-event safety.

---

## Summary of Key Decisions (Quick Reference)

| Decision | Choice | Primary reason |
|---|---|---|
| Architecture style | Layered + feature-based hybrid | Find-by-feature, understand-by-layer |
| Primary database | PostgreSQL | ACID transactions for financial/purse integrity |
| Real-time/cache layer | Redis | Sub-ms hot-state reads, Socket.IO multi-server pub/sub, distributed locks |
| Real-time transport | Socket.IO + Redis adapter | Mature room/broadcast model, horizontal-scale-ready |
| Dependency management | Manual composition root (no DI framework) | Testability without framework complexity at this scale |
| Frontend language | JavaScript + JSX (no TypeScript) | Per project decision; runtime-validated shared contracts substitute for compile-time types |
| Shared client/server contracts | Runtime validation schemas (e.g., Zod) in a shared folder | Prevents frontend/backend validation drift without TypeScript |
| Server state vs. realtime state | Split into two separate client-side systems | Different consistency/update-frequency profiles need different tools |
| Phase 1 service topology | Modular monolith | Avoids premature distributed-systems complexity; folder structure is migration-ready |
| Bid concurrency control | DB row-level locks / Redis distributed lock | Guarantees exactly one winning bid under simultaneous submissions |

---

*End of Phase 1 Architecture Document.*
