# AuctionZone — Technical Documentation

> A real-time cricket player auction platform for colleges and IEEE Student Branches.
> Admins run a live auction; team leaders bid against a countdown timer; viewers spectate — all synchronized in real time.

---

## 1. Executive Summary

**AuctionZone** is a full-stack web application that recreates the experience of an IPL-style cricket player auction for a college / student-club setting. An **admin** creates an auction, adds teams and players, and runs a live event. **Team leaders** join with a code and place competing bids on the player currently "on the block" while a server-owned countdown ticks down. **Viewers** watch the whole thing live. When the timer expires, the highest bidder wins the player, the team's purse is debited, and the next player comes up automatically (or the admin picks the next one manually).

The platform is built for **concurrency correctness** (no two bids can corrupt a sale), **real-time synchronization** (every participant sees the same state within milliseconds), and a **polished, animated cricket-themed UI** (claymorphism design, synthesized sound effects, confetti).

| | |
|---|---|
| **Domain** | Live sports/player auctions |
| **Primary users** | Auction admins, team leaders, viewers |
| **Core interaction** | Real-time competitive bidding against a timer |
| **Architecture** | Decoupled SPA frontend + REST/WebSocket backend |
| **Key challenge solved** | Race-free concurrent bidding via DB row-locking |

---

## 2. Technology Stack

### Frontend (`/src`) — Port 5173
| Concern | Technology |
|---|---|
| Build tool / dev server | **Vite 8** |
| UI framework | **React 19** (JSX, no TypeScript) |
| Styling | **Tailwind CSS v4** (via `@tailwindcss/vite`) |
| Routing | **React Router v7** (`createBrowserRouter`) |
| Server state / data fetching | **TanStack Query v5** |
| Client/UI state | **Zustand v5** (auth store, live-auction store, UI store) |
| Forms + validation | **React Hook Form** + **Zod v4** (`@hookform/resolvers`) |
| HTTP client | **Axios** |
| Real-time | **Socket.IO client v4** |
| Icons | **lucide-react** |
| Utilities | **clsx**, **tailwind-merge** |
| Linting | **Oxlint** |

### Backend (`/server`) — Port 4000
| Concern | Technology |
|---|---|
| Runtime | **Node.js** (CommonJS) |
| Language | **TypeScript 5** |
| Web framework | **Express 4** |
| ORM | **Prisma 5** |
| Primary database | **PostgreSQL** (hosted on **NeonDB**) |
| Cache / pub-sub | **Redis** (hosted on **Upstash**) via **ioredis** |
| Real-time | **Socket.IO v4** + **@socket.io/redis-adapter** |
| Auth | **JWT** (`jsonwebtoken`) + **bcryptjs** password hashing |
| Security middleware | **Helmet**, **CORS**, **cookie-parser** |
| Validation | **Zod v3** |
| Logging | **Pino** + **pino-http** (structured logging) |
| Dev runner | **tsx** (watch mode) |
| Testing | **Vitest** |

---

## 3. High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                      BROWSER (SPA)                           │
│  React 19 + Vite                                            │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────┐  │
│  │ TanStack     │  │  Zustand      │  │ Socket.IO client │  │
│  │ Query (REST) │  │  stores       │  │ (live-auction)   │  │
│  └──────┬───────┘  └──────────────┘  └────────┬─────────┘  │
└─────────┼──────────────────────────────────────┼────────────┘
          │ HTTPS REST (Axios)                    │ WebSocket
          │ /api/v1/*                             │ auction rooms
┌─────────▼──────────────────────────────────────▼────────────┐
│                   EXPRESS + SOCKET.IO SERVER                  │
│                                                              │
│  Middleware: helmet · cors · cookie-parser · pino-http       │
│              authenticate · authorize · validate · rateLimit │
│                                                              │
│  Feature modules (routes→controller→service→repository):     │
│    auth · auction · team · player · bidding                  │
│                                                              │
│  Domain engines (pure/transactional logic):                  │
│    auctionEngine · bidEngine · budgetEngine ·                │
│    winnerEngine · timerEngine · realtimeEngine               │
└───────────┬───────────────────────────────┬─────────────────┘
            │ Prisma                         │ Redis adapter
┌───────────▼─────────────┐      ┌───────────▼─────────────────┐
│  PostgreSQL (NeonDB)    │      │  Redis (Upstash)            │
│  users, auctions, teams,│      │  Socket.IO pub/sub fan-out  │
│  players, bids,         │      │  rate-limit counters        │
│  participants, audit,   │      └─────────────────────────────┘
│  refresh tokens         │
└─────────────────────────┘
```

**Design principles**
- **Layered backend**: every feature follows `routes → controller → service → repository`, keeping HTTP concerns, business logic, and data access separate.
- **Domain engines**: high-risk logic (bidding, budgets, winner resolution, timers) lives in dedicated, mostly pure engines that are unit-testable without HTTP or sockets.
- **Transport-agnostic domain**: engines/services never import Socket.IO directly — they call `realtimeEngine.broadcast()`, so business logic stays testable.
- **Horizontally scalable real-time**: the Redis adapter fans out socket broadcasts across multiple server instances.

---

## 4. Data Model (PostgreSQL via Prisma)

Nine core entities. All tables use UUID primary keys, `snake_case` column mapping, and soft-delete/audit columns (`created_at`, `updated_at`, `deleted_at`, `created_by`, `updated_by`, `deleted_by`).

### Entities

**`User`** — a registered account.
- `username` (unique), `passwordHash` (bcrypt), `name`, optional `email`/`avatarUrl`
- `role`: `admin` | `team_leader` | `viewer` (default **admin** — every registrant can create auctions)
- Owns auctions, leads teams, places bids, holds refresh tokens.

**`Auction`** — a single auction event.
- `adminId` (owner), `name`, `joinCode` (unique), `sportType` (default `cricket`)
- `status`: `draft` → `ready` → `live` → `paused` → `completed`
- `rules` (JSON): bid increment, timer seconds, pause-after-sold, squad reserve rules, player order
- `startedAt` / `endedAt`

**`Team`** — a bidding team within an auction.
- `name`, `leaderName`, optional `leaderPhotoUrl`, `joinCode` (unique)
- `leaderId` → the `User` who leads it
- `startingPurse` / `remainingPurse` (`Decimal(12,2)` — money-safe)
- Unique constraint on `(auctionId, name)`

**`Player`** — an auctionable player.
- `name`, `basePrice`, optional `photoUrl`, `metadata` (JSON)
- `status`: `pending` → `on_block` → `sold` | `unsold`
- Live bid tracking: `currentBidAmount`, `currentBidTeamId`
- Sale record: `soldToTeamId`, `soldPrice`
- `sequenceOrder` for ordered auctions

**`Bid`** — an immutable record of a single bid.
- Links `auction`, `player`, `team`, `placedBy` (user), `amount`, `createdAt`
- Append-only ledger; indexed by `(auctionId, createdAt)` and `playerId`

**`AuctionParticipant`** — join record linking a user to an auction with a per-auction role. Unique on `(auctionId, userId)`.

**`AuditLog`** — records admin overrides (e.g. `player.override_sold`, `player.mark_unsold`) with actor, target, reason, and metadata.

**`RefreshToken`** — hashed refresh tokens with expiry/revocation and rotation (`replacedById`) for secure session renewal.

### Money handling
All monetary fields use PostgreSQL `Decimal(12, 2)` (never floats). `remainingPurse` is a **denormalized cache** of bid history that is only ever mutated inside the same transaction as the winning-bid finalization (see §6).

---

## 5. Authentication & Authorization

### Auth flow (username + password)
| Endpoint | Purpose |
|---|---|
| `POST /api/v1/auth/register` | `{ username, name, password }` → creates user (role `admin`), returns `{ user, accessToken }` + httpOnly refresh cookie |
| `POST /api/v1/auth/login` | `{ username, password }` → validates bcrypt hash, returns access token + refresh cookie |
| `POST /api/v1/auth/refresh` | Rotates refresh token, issues new access token |
| `POST /api/v1/auth/logout` | Revokes refresh token (authenticated) |
| `GET /api/v1/auth/me` | Returns current user (authenticated) |

- **Access tokens**: short-lived JWT (default `15m`), sent as `Bearer` header.
- **Refresh tokens**: long-lived (default `30d`), stored **hashed** in DB, delivered as an **httpOnly cookie**, and **rotated** on every refresh (old token marked replaced).
- **Passwords**: bcrypt with configurable cost (default 12).

### Two-level role model
- **Platform role** (`User.role`) — global capability; every registered user is `admin` and can create auctions.
- **Per-auction role** (`AuctionParticipant.role` / `auction.myRole`) — computed server-side (`admin` / `team_leader` / `viewer`), distinct from the global role. This governs what a user can do *within a specific auction* (e.g., only that auction's team leaders may bid).

### Middleware chain
`authenticate` (verify JWT) → `authorize(ROLES.*)` (role gate) → `validate(zodSchema)` (input validation) → `rateLimit` (Redis-backed throttle) → controller.

Socket connections are authenticated separately via `socketAuthMiddleware`, which validates the JWT passed in the connection `auth.token`.

---

## 6. The Bidding Engine — Concurrency-Safe by Design

Placing a bid is described in the codebase as *"the single highest-risk operation in the system."* Multiple team leaders may bid on the same player simultaneously, and the timer may fire to finalize a sale at the same moment. AuctionZone solves this **at the database level**, not with fragile application-level coordination.

### Row-level locking as the serialization point
Both `bidEngine.placeBid()` and `winnerEngine.finalizeSale()` open a Prisma transaction and immediately take a **PostgreSQL `SELECT ... FOR UPDATE` lock on the player row**:

```sql
SELECT id FROM players WHERE id = ${playerId} FOR UPDATE
```

Because only **one player is ever "on the block"** at a time, and every operation that touches that player (competing bids + the timer-driven sale) contends for the *same* row lock, Postgres itself serializes them. There is no lost-update or double-sale window.

### Bid validation (inside the locked transaction)
1. Auction must be `live`; player must be `on_block`.
2. Bid must be ≥ `currentBid + increment` (increment from `auction.rules`, default 100).
3. `budgetEngine.assertCanAfford()` checks the team's `remainingPurse`, optionally reserving purse to still fill a minimum squad size.
4. Insert the immutable `Bid` row and update the player's `currentBidAmount` / `currentBidTeamId`.

Transaction timeouts are raised above Prisma's 5s default (`maxWait: 10s`, `timeout: 20s`) so a burst of contending bids can't trip a mid-flight timeout.

### Winner resolution (on timer expiry)
`winnerEngine.finalizeSale()` re-takes the player lock, then:
- If there's a current bid → mark `sold`, set `soldToTeamId`/`soldPrice`, and `budgetEngine.deduct()` debits the team's purse **in the same transaction**.
- Otherwise → mark `unsold`.

`remainingPurse` is only ever written here, guaranteeing it stays a consistent cache of bid history.

---

## 7. Real-Time Auction Flow (Socket.IO)

The server owns a **single authoritative countdown per auction** (`timerEngine`, an in-process timer keyed by auction ID). Clients only render a value synced to it — they never own the clock. Every bid **resets** the timer.

### Server → client broadcast events
| Event | Meaning |
|---|---|
| `auction:player-on-block` | A new player is up for bidding (`{ player, timerSeconds }`) |
| `bid:accepted` | A bid was accepted (`{ playerId, teamId, teamName, amount, timerSeconds }`) — broadcast room-wide |
| `player:sold` | Player sold to highest bidder |
| `player:unsold` | Player received no bids |
| `auction:waiting-for-pick` | (pause-after-sold mode) admin must pick the next player |
| `auction:ended` | No pending players remain; auction complete |

### Client → server events
| Event | Meaning |
|---|---|
| `auction:join` | Join the auction room; server returns a full snapshot + live state so late joiners catch up mid-bid |
| `bid:place` | `{ auctionId, playerId, amount }` → routed to `biddingService.placeBid`; ack returns success or a **private** rejection (only the originating client sees a rejected bid) |

### End-to-end sequence (one player)
1. Admin advances → server sets player `on_block`, broadcasts `auction:player-on-block`, starts the timer.
2. Team leaders emit `bid:place`; each accepted bid broadcasts `bid:accepted` and **resets** the countdown.
3. Timer expires → `winnerEngine.finalizeSale()` resolves sold/unsold, broadcasts the result, debits purse.
4. After a brief 3s pause (so spectators register the result):
   - **Auto-advance mode** → next pending player goes on the block automatically.
   - **Pause-after-sold mode** → broadcast `auction:waiting-for-pick`; admin manually picks next.
5. When no pending players remain → auction marked `completed`, `auction:ended` broadcast.

### Scaling
Socket.IO uses the **Redis adapter** (`@socket.io/redis-adapter`), so broadcasts fan out across all server instances. Rooms are namespaced as `auction:{auctionId}`. *(Note: the in-process `timerEngine` is a documented Phase-1 simplification; the production upgrade path is a Redis-TTL-backed scheduler so timers survive restarts and horizontal scale-out.)*

---

## 8. REST API Reference

Base path: `/api/v1`. All routes require authentication unless noted; role gates shown in brackets.

### Auth (`/auth`)
`POST /register` · `POST /login` · `POST /refresh` · `POST /logout` · `GET /me`

### Auctions (`/auctions`)
| Method & Path | Role | Purpose |
|---|---|---|
| `POST /join-as-leader` | any auth | Join an auction as team leader (rate-limited) |
| `POST /join-as-viewer` | any auth | Join an auction as viewer (rate-limited) |
| `POST /` | admin | Create auction |
| `GET /` | admin | List own auctions |
| `GET /joined` | any auth | List auctions the user has joined |
| `GET /:id` | any auth | Get auction |
| `PATCH /:id` | admin | Update auction |
| `POST /:id/publish` | admin | Publish (draft → ready) |
| `POST /:id/start` | admin | Start (→ live) |
| `POST /:id/pause` | admin | Pause |
| `POST /:id/resume` | admin | Resume |
| `POST /:id/end` | admin | End auction |
| `GET /:id/snapshot` | any auth | Full auction state snapshot |
| `GET /:id/results` | any auth | Final standings / rosters |

### Teams (nested + standalone)
- `POST /auctions/:auctionId/teams` [admin] · `GET /auctions/:auctionId/teams`
- `PATCH /teams/:teamId` [admin] · `DELETE /teams/:teamId` [admin]

### Players (nested + standalone)
- `POST /auctions/:auctionId/players` [admin] · `POST /auctions/:auctionId/players/bulk-import` [admin] · `GET /auctions/:auctionId/players`
- `PATCH /players/:playerId` [admin] · `DELETE /players/:playerId` [admin]

### Bidding
| Method & Path | Role | Purpose |
|---|---|---|
| `POST /auctions/:auctionId/next-player` | admin | Put next player on the block |
| `GET /auctions/:auctionId/bids` | any auth | Bid history (cursor-paginated) |
| `POST /auctions/:auctionId/bids` | team leader | Place a bid (REST fallback; rate-limited) |
| `POST /auctions/:auctionId/players/:playerId/override-sold` | admin | Manually mark sold (audited) |
| `POST /auctions/:auctionId/players/:playerId/mark-unsold` | admin | Manually mark unsold (audited) |

### Health
`GET /health` (liveness) · `GET /health/ready` (readiness — pings Postgres + Redis)

---

## 9. Frontend Architecture

### Routing (`src/app/router.jsx`)
- `/` — Home / auth gate (login + register tabs)
- Protected (behind `RequireSession`):
  - `/create` — create auction
  - `/bid` — join an auction as team leader
  - `/view` — join an auction as viewer
  - `/my-auctions` — auctions owned/joined
  - `/auction/:id/live` — the live auction stage (inside `AuctionLayout`)
  - `/auction/:id/results` — final results
- `*` → redirect to `/`

### State management (Zustand)
- **`authStore`** — access token + current user
- **`liveAuctionStore`** — the live auction's real-time state (current player, timer, bids, result); the *only* thing components read during a live auction
- **`uiStore`** — UI-level state

The `useAuctionSocket(auctionId)` hook is the sole bridge between the socket and the store: it joins the room, translates raw socket events into store updates, hydrates late joiners from the server snapshot, and exposes a promise-based `placeBid()`. **Components never touch the socket directly.**

### Feature modules (`src/features`)
- **`auction-setup`** — create-auction form, generated join codes, existing-auction list, join-as-leader/viewer forms
- **`live-auction`** — the live stage: `PlayerCenterStage`, `CountdownRing`, `TeamSidePanel`, `PlayerPickerPanel` (admin grid picker), `ConfettiBurst`

### Services layer (`src/services`)
- `apiClient.js` — Axios instance (base URL, credentials, token injection)
- `auth.js` / `auctions.js` — typed REST wrappers
- `socketClient.js` — single lazily-created, reused Socket.IO connection per session

### Reusable UI (`src/components/ui`)
`Button`, `Card`, `Input`, `Spinner`, `CoinIcon`, `CurrencyAmount`, `PhotoUploadField`.

---

## 10. Signature UX Features

- **Claymorphism design system** — a `.clay` class using dual-tone box-shadows (no background fill); backgrounds are set per-component (`bg-card` / `bg-muted`) to avoid CSS cascade-layer bugs. Paired with a cricket color palette, `background.jpg`, SVG cricket decorations (bat/ball/batsman art), and a custom coin icon.
- **CSS animations** — `player-enter`, `bid-pop`, `sold-pop`, `ring-pulse`, `number-shake`, `float-in`, applied via class names and re-triggered on React `key`-prop remount.
- **Web Audio API sound effects** — every sound (bid, sold, tick, etc.) is **synthesized in-browser**; there are **no audio files** to ship.
- **Canvas confetti** — celebratory burst on a sale.
- **Client-side photo pipeline** — player/leader photos are compressed on a `<canvas>`, converted to base64, and stored directly as PostgreSQL `TEXT` (the Express JSON body limit is raised to 2 MB to accommodate them).

---

## 11. Configuration & Environment

### Backend environment variables (validated at boot via Zod — fail-fast)
| Variable | Default | Notes |
|---|---|---|
| `NODE_ENV` | `development` | `development` \| `test` \| `staging` \| `production` |
| `PORT` | `4000` | |
| `DATABASE_URL` | — (required) | PostgreSQL / NeonDB connection string |
| `REDIS_URL` | — (required) | Redis / Upstash connection string |
| `JWT_ACCESS_SECRET` | — (required, ≥16 chars) | |
| `JWT_REFRESH_SECRET` | — (required, ≥16 chars) | |
| `JWT_ACCESS_TTL` | `15m` | |
| `JWT_REFRESH_TTL` | `30d` | |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173` | comma-separated |
| `BCRYPT_COST` | `12` | |

### Frontend
- `VITE_API_BASE_URL` — REST base (`/api/v1`); the socket URL is derived by stripping the `/api/v1` suffix.

---

## 12. Running the Project

### Backend (`/server`)
```bash
npm install
npm run prisma:generate     # generate Prisma client
npm run prisma:migrate      # apply migrations (dev)
npm run prisma:seed         # optional: seed data
npm run dev                 # tsx watch on :4000
# production: npm run build && npm run start
```

### Frontend (repo root)
```bash
npm install
npm run dev                 # Vite dev server on :5173
npm run build               # production build → /dist
npm run preview             # preview the build
```

### Useful backend scripts
`prisma:deploy` (prod migrations) · `prisma:clean` (wipe data) · `lint` (ESLint) · `test` (Vitest).

---

## 13. Security & Operational Posture

- **Helmet** sets secure HTTP headers; **CORS** locked to an allow-list with credentials.
- **JWT** access tokens + **hashed, rotating** refresh tokens in httpOnly cookies.
- **bcrypt** password hashing (cost 12).
- **Zod validation** on every request body (and env config at boot).
- **Redis-backed rate limiting** on sensitive endpoints (auth: 20/60s, auction-join: 20/60s, bidding: 15/10s).
- **Audit logging** for all admin overrides (override-sold, mark-unsold) with actor, target, and reason.
- **Structured logging** via Pino for observability.
- **Health/readiness probes** (`/health`, `/health/ready`) for orchestration.
- **Centralized error handling** via typed errors (`ConflictError`, `NotFoundError`, `AuthorizationError`) and an Express `errorHandler`.

---

## 14. Design Decisions & Trade-offs

| Decision | Rationale |
|---|---|
| **DB row-lock for bidding** (vs. app-level locks/queues) | Postgres serializes contending bids + sale finalization on one player row — correct, simple, no extra infra. |
| **Server-authoritative timer** | Prevents clients from cheating the clock; every client renders the same synced value. |
| **Domain engines decoupled from transport** | Business logic is unit-testable without HTTP/sockets; `realtimeEngine` is the single broadcast seam. |
| **Denormalized `remainingPurse`** | Fast reads; kept consistent by only ever writing it inside the winning-bid transaction. |
| **In-process timer (Phase 1)** | Simple and correct for single-process ownership; documented upgrade path to Redis-TTL scheduler for multi-instance. |
| **Base64 photos in Postgres TEXT** | Avoids a separate object store for a small-scale event app; client-side compression keeps payloads small. |
| **Every registrant is `admin`** | Low-friction: anyone can spin up an auction; per-auction roles handle in-event permissions. |
| **Redis adapter for Socket.IO** | Enables horizontal scale-out of the real-time layer. |

---

## 15. Repository Layout

```
Auction Zone 1/
├── src/                          # React frontend
│   ├── app/                      # pages + router (Home, Create, Live, Results, ...)
│   ├── features/                 # auction-setup, live-auction feature modules
│   ├── components/               # ui/ + layout/ reusable components
│   ├── hooks/                    # useAuctionSocket, useAuth, useSoundEffects
│   ├── services/                 # apiClient, auth, auctions, socketClient
│   ├── state/                    # Zustand stores (auth, liveAuction, ui)
│   ├── schemas/                  # Zod form schemas
│   ├── lib/                      # imageCompress, soundEffects, utils
│   └── assets/                   # background, coin, cricket decorations
│
├── server/                       # Express + TypeScript backend
│   ├── src/
│   │   ├── app.ts / server.ts    # app assembly + HTTP/socket bootstrap
│   │   ├── config/               # env (Zod-validated)
│   │   ├── constants/            # auction status, roles, transitions
│   │   ├── db/                   # prisma, redis clients
│   │   ├── engines/              # auction, bid, budget, winner, timer, realtime
│   │   ├── features/             # auth, auction, team, player, bidding (layered)
│   │   ├── middleware/           # authenticate, authorize, validate, rateLimit, errorHandler
│   │   ├── sockets/              # io, socketAuth, bidding.events
│   │   ├── validation/           # Zod request schemas
│   │   └── utils/                # jwt, password, errors, joinCode, ...
│   └── prisma/                   # schema.prisma, migrations, seed, clean
│
└── docs/                         # phase-by-phase architecture docs (Phase 1–6)
```

---

## 16. Documentation Map (`/docs`)

The project was built in documented phases; deeper architecture references live in `/docs`:
- **PHASE-1-ARCHITECTURE.md** — system architecture, the critical bidding/timer flow
- **PHASE-2-FRONTEND-ARCHITECTURE.md** — frontend structure, state, socket integration
- **PHASE-3-BACKEND-ARCHITECTURE.md** — layered backend, engines, event tables
- **PHASE-4-DATABASE-ARCHITECTURE.md** — schema, transactions, money handling
- **PHASE-5-ADMIN-PANEL-ARCHITECTURE.md** — admin controls
- **PHASE-6-INFRASTRUCTURE-SECURITY.md** — deployment, security posture

---

*Generated as a presentation-ready technical overview of AuctionZone.*
