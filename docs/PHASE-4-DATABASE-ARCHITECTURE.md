# AuctionZone — Phase 4 Database Architecture

**Engine:** PostgreSQL. **Scope:** documentation only — no SQL, no Prisma schema code. Builds on Phase 1 §2.8 (Postgres = truth, Redis = speed) and Phase 3's repository/transaction expectations.

---

## 1. Naming Convention

- Tables: plural, `snake_case` (`users`, `auction_participants`).
- Columns: `snake_case`; foreign keys named `<singular_referenced_table>_id` (`team_id`, `auction_id`).
- Enums: `snake_case` values, named `<table>_status` or `<table>_role` where applicable.
- Prisma maps these to `camelCase` JS/TS field names at the ORM boundary (Phase 1 §11.5), so the database stays SQL-idiomatic while application code stays JS-idiomatic — neither side has to compromise its own convention.

---

## 2. Entity Overview & Cardinality

| Entity | Purpose | Key relationships |
|---|---|---|
| `users` | Every person: admins, team leaders, viewers | 1 user → many auctions (as admin), 1 user → many teams (as leader), 1 user → many `auction_participants` |
| `auctions` | One auction event | 1 auction → many `teams`, many `players`, many `bids`, many `auction_participants` |
| `teams` | A team competing in one specific auction | 1 team → many `bids` (as bidder), 1 team → many `players` (as owner of sold players) |
| `players` | One auctionable entity within one auction's pool | belongs to 1 `auction`, optionally belongs to 1 `team` once sold |
| `bids` | Immutable ledger of every accepted bid | belongs to 1 `player`, 1 `team`, 1 `auction` (denormalized), placed by 1 `user` |
| `auction_participants` | Membership/role of a user within a specific auction | belongs to 1 `auction`, 1 `user` |
| `audit_logs` | Record of sensitive/manual actions (overrides) | optionally belongs to 1 `auction`, performed by 1 `user` |
| `refresh_tokens` | Auth session continuity | belongs to 1 `user` |

This is a deliberately small entity set (8 tables) for Phase 1 scope — every table earns its place by serving a flow documented in Phase 1 §3. No speculative tables (e.g., a generic "organizations" multi-tenant table) are added yet; multi-tenancy is future scope (§9) and is achievable later as an additive migration, not a redesign, because every auction already scopes cleanly to a single `admin_id`.

---

## 3. Table-by-Table Design

### 3.1 `users`

| Column | Type | Constraints | Purpose |
|---|---|---|---|
| `id` | uuid | PK, default random | Stable identity not guessable/enumerable, unlike a serial integer — relevant since user ids may appear in shareable contexts later |
| `email` | varchar | unique, not null | Login identity |
| `password_hash` | varchar | not null | bcrypt/argon2 hash (Phase 3 §12) — never plaintext, never reversible |
| `name` | varchar | not null | Display name |
| `avatar_url` | varchar | nullable | Profile image |
| `role` | enum(`admin`,`team_leader`,`viewer`) | not null, default `viewer` | **Platform-level default role** (what a freshly registered user is). Per-auction role is separately tracked in `auction_participants`, because the same user can be an Admin of their own auction and a Viewer in someone else's — a single global role column couldn't express that, so this column only sets the default for auctions the user creates themselves |
| `created_at` | timestamptz | not null, default now() | |
| `updated_at` | timestamptz | not null, auto-update | |
| `deleted_at` | timestamptz | nullable | Soft delete (§6) |
| `created_by` | uuid | FK → `users.id`, nullable | Self-referencing; null for self-registered users, populated for future Super-Admin-provisioned accounts |
| `updated_by` | uuid | FK → `users.id`, nullable | Last actor to modify this row |
| `deleted_by` | uuid | FK → `users.id`, nullable | Who performed the soft delete |

**Why self-referencing audit FKs:** `created_by`/`updated_by`/`deleted_by` reference `users.id` itself rather than a generic "actor string," so audit data stays joinable and queryable (e.g., "show me every account this admin provisioned") rather than being an opaque text field.

### 3.2 `auctions`

| Column | Type | Constraints | Purpose |
|---|---|---|---|
| `id` | uuid | PK | |
| `admin_id` | uuid | FK → `users.id`, not null, `ON DELETE RESTRICT` | The organizing owner. RESTRICT (not CASCADE) — a user account must not be deletable while they still own live/historical auctions; the account must be reassigned or the auctions archived first, a deliberate friction point protecting historical data integrity |
| `name` | varchar | not null | |
| `status` | enum(`draft`,`ready`,`live`,`paused`,`completed`) | not null, default `draft` | Drives the Auction Engine's state machine (Phase 3 §7) |
| `join_code` | varchar | unique, nullable | Null while `draft`; generated on publish. Nullable+unique together requires a **partial unique index** (`WHERE join_code IS NOT NULL`), since multiple draft auctions all having `NULL` must not violate uniqueness |
| `sport_type` | varchar | not null, default `'cricket'` | Forward-compatible with Phase 1 §1.5's multi-sport future scope without a schema change later |
| `rules` | jsonb | not null, default `{}` | Flexible per-tournament configuration: bid increment table, purse-reserve-for-min-squad toggle, per-player timer duration, player ordering strategy. JSONB chosen deliberately here (Phase 1 §2.8) because these rules genuinely vary per tournament and forcing every possible rule into its own column would mean a schema migration every time a new configurable rule is invented |
| `started_at` / `ended_at` | timestamptz | nullable | Populated on the corresponding lifecycle transition |
| `created_at`, `updated_at`, `deleted_at` | timestamptz | | |
| `created_by`, `updated_by`, `deleted_by` | uuid | FK → `users.id` | |

**Soft delete on auctions specifically:** never hard-deleted, because a completed auction is the permanent auditable record Phase 1 §3.7/Business Goal G3 depends on. "Delete" in the UI for an Admin only ever soft-deletes (hides from their list); the row and all its children remain queryable for dispute resolution.

### 3.3 `teams`

| Column | Type | Constraints | Purpose |
|---|---|---|---|
| `id` | uuid | PK | |
| `auction_id` | uuid | FK → `auctions.id`, not null, `ON DELETE CASCADE` | A team has no meaning outside its auction — CASCADE is correct here (deleting a draft auction legitimately should remove its draft teams), unlike the `admin_id` FK above |
| `name` | varchar | not null | |
| `leader_id` | uuid | FK → `users.id`, nullable, `ON DELETE SET NULL` | Nullable because a team can exist unassigned until an Admin assigns a leader (Phase 1 §3.2); SET NULL so a leader's account deletion doesn't cascade-delete the team itself — it just becomes unassigned again |
| `starting_purse` | numeric(12,2) | not null, check `> 0` | Decimal type, not float — money must never use floating point (classic rounding-error bug class) |
| `remaining_purse` | numeric(12,2) | not null, check `>= 0` | **Deliberately denormalized.** Could be derived by summing `bids` for this team, but that requires aggregating the entire bid history on every single purse check — and purse checks happen on every bid attempt (Phase 1 §3.5 step 3c), which is the hottest path in the system. Storing it directly, updated transactionally in the same transaction that inserts a winning bid (§7), trades a small denormalization-consistency risk (mitigated by always updating both within one DB transaction) for a massive read-performance win exactly where it matters most |
| `created_at`, `updated_at`, `deleted_at`, `created_by`, `updated_by`, `deleted_by` | | | |

**Unique constraint:** `(auction_id, name)` — team names must be unique within one auction, but the same name is fine across different auctions.

### 3.4 `players`

| Column | Type | Constraints | Purpose |
|---|---|---|---|
| `id` | uuid | PK | |
| `auction_id` | uuid | FK → `auctions.id`, not null, `ON DELETE CASCADE` | |
| `name` | varchar | not null | |
| `base_price` | numeric(12,2) | not null, check `>= 0` | Starting bid floor |
| `photo_url` | varchar | nullable | |
| `metadata` | jsonb | default `{}` | Sport-specific attributes (batting/bowling style, stats) — same JSONB rationale as `auctions.rules`: this varies by sport/tournament and shouldn't force a migration per new attribute |
| `status` | enum(`pending`,`on_block`,`sold`,`unsold`) | not null, default `pending` | Drives Winner Engine logic (Phase 3 §7) |
| `current_bid_amount` | numeric(12,2) | nullable | **Denormalized live state**, mirrors the same reasoning as `teams.remaining_purse`: the Bid Engine needs "what's the current bid on this player" on every single bid attempt; deriving it via `MAX(bids.amount) WHERE player_id = ...` under concurrent load is both slower and, without extreme care, more race-prone than reading/writing one locked row. The `bids` table remains the durable, complete history regardless — this column is a fast-read cache of its own last row, not a replacement for it |
| `current_bid_team_id` | uuid | FK → `teams.id`, nullable | Companion to the above |
| `sold_to_team_id` | uuid | FK → `teams.id`, nullable, `ON DELETE RESTRICT` | RESTRICT — a team with sold players attached must not be deletable mid/post-auction, protecting the historical record |
| `sold_price` | numeric(12,2) | nullable | Set once, on sale finalization; immutable after (enforced at the service layer, not the DB, since "immutable after set" isn't a constraint Postgres expresses cleanly without a trigger, and a trigger here would duplicate logic the Winner Engine already owns) |
| `sequence_order` | integer | nullable | Explicit ordering when the auction uses sequential (not randomized) player order |
| `created_at`, `updated_at`, `deleted_at`, `created_by`, `updated_by`, `deleted_by` | | | |

### 3.5 `bids`

| Column | Type | Constraints | Purpose |
|---|---|---|---|
| `id` | uuid | PK | |
| `auction_id` | uuid | FK → `auctions.id`, not null | **Denormalized** (technically derivable via `player_id → players.auction_id`) — included directly because bid-history queries are almost always scoped "all bids in this auction" (Phase 3 `GET /auctions/:id/bids`), and avoiding a join on the hottest-write, frequently-read table is worth the small denormalization |
| `player_id` | uuid | FK → `players.id`, not null, `ON DELETE CASCADE` | |
| `team_id` | uuid | FK → `teams.id`, not null, `ON DELETE RESTRICT` | RESTRICT — a bid history entry must never be orphaned by a team deletion; this is exactly the kind of permanent record Business Goal G3 requires |
| `placed_by` | uuid | FK → `users.id`, not null | The specific Team Leader user who placed it (a team could in principle have its `leader_id` reassigned later; this column preserves who *actually* placed each historical bid, independent of current team assignment) |
| `amount` | numeric(12,2) | not null, check `> 0` | |
| `created_at` | timestamptz | not null, default now() | **No `updated_at`, no `deleted_at`, no soft-delete columns at all.** This is deliberate: `bids` is an append-only ledger. A bid, once accepted and persisted, is a historical fact — it is never edited or removed, even by an Admin override (an override creates a *new* audit log entry and a finalized sale, it does not rewrite bid history). This is the strongest data-integrity guarantee in the schema, enforced by simply never exposing an update/delete code path for this table at the repository layer |

### 3.6 `auction_participants`

| Column | Type | Constraints | Purpose |
|---|---|---|---|
| `id` | uuid | PK | |
| `auction_id` | uuid | FK → `auctions.id`, not null, `ON DELETE CASCADE` | |
| `user_id` | uuid | FK → `users.id`, not null, `ON DELETE CASCADE` | If a user account is deleted, their participation record in past auctions is removed too — acceptable here (unlike bids/teams) because this table tracks *membership*, not the auction's financial/result record |
| `role` | enum(`admin`,`team_leader`,`viewer`) | not null | The user's role **within this specific auction** — see §3.1's note on why this can't live solely on `users` |
| `joined_at` | timestamptz | not null, default now() | |

**Unique constraint:** `(auction_id, user_id)` — a user joins a given auction exactly once; rejoining updates `joined_at` rather than duplicating the row.

### 3.7 `audit_logs`

| Column | Type | Constraints | Purpose |
|---|---|---|---|
| `id` | uuid | PK | |
| `auction_id` | uuid | FK → `auctions.id`, nullable | Nullable to also support future platform-level (non-auction-scoped) audit events, e.g., a future Super Admin action |
| `actor_id` | uuid | FK → `users.id`, not null | Who performed the action |
| `action` | varchar | not null | Machine-readable action key, e.g. `player.override_sold`, `auction.end` |
| `target_type` | varchar | not null | e.g. `player`, `auction`, `team` — polymorphic reference pattern |
| `target_id` | uuid | not null | The affected row's id (not a literal FK, since `target_type` varies — a true polymorphic association; application-level integrity, not DB-enforced, which is an accepted trade-off for this specific cross-cutting table) |
| `reason` | text | nullable | Required by the service layer for destructive/override actions (Phase 3's override endpoints), even though the column itself is nullable to also allow lower-stakes audit entries that don't need one |
| `metadata` | jsonb | default `{}` | Before/after snapshot of the affected fields, for full reconstructability of what changed |
| `created_at` | timestamptz | not null, default now() | Immutable, append-only — same reasoning as `bids` |

### 3.8 `refresh_tokens`

| Column | Type | Constraints | Purpose |
|---|---|---|---|
| `id` | uuid | PK | |
| `user_id` | uuid | FK → `users.id`, not null, `ON DELETE CASCADE` | |
| `token_hash` | varchar | unique, not null | The token itself is never stored — only its hash, so a database leak doesn't directly yield usable session tokens (Phase 3 §4) |
| `expires_at` | timestamptz | not null | |
| `revoked_at` | timestamptz | nullable | Set on logout or on rotation-theft detection |
| `replaced_by_id` | uuid | FK → `refresh_tokens.id`, nullable, self-referencing | Forms the rotation chain (Phase 3 §4) — lets the auth service detect reuse of an already-rotated-out token |
| `created_at` | timestamptz | not null, default now() | |

---

## 4. Normalization

The schema is in **3NF** for all transactional tables (`users`, `auctions`, `teams`, `players`, `bids`, `auction_participants`, `refresh_tokens`) — no column is derivable from other columns in the same table, no partial dependencies on composite keys. The two deliberate, explicitly justified denormalizations (`teams.remaining_purse`, `players.current_bid_amount`/`current_bid_team_id`) are the only departures, both made for the same documented reason (§3.3, §3.4): the read pattern they serve is the single hottest, most latency-sensitive path in the entire system, and both are kept consistent by being written only inside the same locked transaction that writes their source-of-truth row in `bids` (§7) — never updated independently.

---

## 5. Indexes

| Table | Index | Purpose |
|---|---|---|
| `users` | unique on `email` | Login lookup, uniqueness enforcement |
| `auctions` | unique partial on `join_code WHERE join_code IS NOT NULL` | Join-code lookup, allows multiple NULLs |
| `auctions` | btree on `admin_id` | "List my auctions" query |
| `teams` | unique on `(auction_id, name)` | Constraint + fast name lookup |
| `teams` | btree on `leader_id` | "Which team(s) does this user lead" |
| `players` | btree on `(auction_id, status)` | Filtering pool by status (pending/sold) is the most common pool query |
| `bids` | btree on `(auction_id, created_at)` | Cursor-paginated bid history (Phase 3 `GET /auctions/:id/bids`) |
| `bids` | btree on `player_id` | All bids for one player (e.g., dispute review) |
| `auction_participants` | unique on `(auction_id, user_id)` | Constraint + membership check on every join attempt |
| `audit_logs` | btree on `(auction_id, created_at)` | Audit trail review per auction |
| `refresh_tokens` | unique on `token_hash`; btree on `user_id` | Token verification; "revoke all sessions for user" |

Indexes are added only where a documented query pattern (from Phase 1's flows or Phase 3's endpoint catalog) needs one — not speculatively, since every index has a write-cost trade-off and `bids`/`players` are write-heavy tables during a live auction.

---

## 6. Soft Deletes, Audit Columns, Timestamp Strategy

- **Soft delete** (`deleted_at` + `deleted_by`) applies to `users`, `auctions`, `teams`, `players` — anything an Admin might "remove" from their UI but where the historical/audit record must survive (Business Goal G3). Application queries filter `WHERE deleted_at IS NULL` by default (enforced at the repository layer, Phase 3 §2, so no feature code can accidentally forget the filter).
- **Soft delete deliberately NOT applied** to `bids` and `audit_logs` — these are append-only ledgers (§3.5, §3.7); there is no "delete" operation for them to support in the first place, so a `deleted_at` column would be dead weight implying a capability that must never exist.
- **`created_by`/`updated_by`/`deleted_by`** are populated by the service layer from the authenticated actor's user id on every write (Phase 3's services always know `req.user`) — never left to a default or inferred.
- **Timestamp strategy:** all timestamps are `timestamptz` (timezone-aware, stored as UTC) — never naive `timestamp` — because AuctionZone's participants (a college fest's organizers, remote team leaders, spectators) are not guaranteed to share a timezone, and a live countdown timer (Phase 1 §3.5) absolutely cannot be ambiguous about timezone.

---

## 7. Transactions, Concurrency, and Bid Locking

This is the schema's most safety-critical concern, directly implementing Phase 1 §2.8 and §3.5.

**The bid-placement transaction** (executed by the Bid Engine, Phase 3 §7), in order:

1. `BEGIN`
2. `SELECT ... FOR UPDATE` on the target `players` row — this is the **serialization point**: if two leaders' bids for the same player arrive within milliseconds, Postgres forces the second transaction to wait until the first commits or rolls back, eliminating the race at the database level rather than relying on application-level mutexes alone.
3. Re-read `current_bid_amount` (now guaranteed up to date, since the lock was just acquired) and validate the new bid exceeds it by at least the configured increment.
4. `SELECT ... FOR UPDATE` on the bidding team's `teams` row; validate `remaining_purse` covers the bid (minus any configured reserve for remaining squad slots).
5. `INSERT` into `bids`.
6. `UPDATE players SET current_bid_amount, current_bid_team_id`.
7. `COMMIT` (releases both locks).
8. If any validation in steps 3–4 fails, `ROLLBACK` before any write — the rejected bid is never persisted, only acknowledged-and-discarded back to the originating client (Phase 1 §3.5 step 5).

**Why row-level locks, not a Redis distributed lock, for this specific operation:** Phase 1 §2.8 mentions Redis distributed locks as an option for the hot path; for the actual financial write, Postgres's native `FOR UPDATE` is preferred over a Redis lock because it ties the lock directly to the same transaction that performs the durable write — there is no window where the lock and the data it protects could become inconsistent due to a process crash between "acquire Redis lock" and "commit Postgres write." Redis locks remain useful for coordinating *ephemeral* state (Phase 3 §11's auto-timeout timer), where the cost of an occasional inconsistency is low; they are intentionally not used for the bid-write itself, where it is not.

**Budget validation** is therefore enforced at two layers redundantly by design (same pattern as Phase 1 §4's role checks): a `CHECK (remaining_purse >= 0)` constraint as the absolute last-resort database-level guarantee (no code path, however buggy, can ever commit a negative purse), and the service-layer pre-check in step 4 above as the actual user-facing validation (which produces a clean `ConflictError`, Phase 3 §6, rather than letting a raw constraint violation reach the client).

**Auction status handling:** legal transitions (`draft → ready → live ⇄ paused → completed`) are enforced in the Auction Engine (Phase 3 §7), not via a database trigger or check constraint — state-machine logic with conditional rules (e.g., "can only `start` if every team has a leader assigned, per a configurable rule") is expressive application logic, not a good fit for SQL constraints, which are better suited to context-free invariants like "purse can't go negative."

---

## 8. Migration Strategy

- **Prisma Migrate**, with every migration committed to version control and applied in CI before deploy — never manually applied to production.
- **Additive-first discipline:** a column is added nullable (or with a default) in one migration and deploy; a follow-up migration tightens it to `NOT NULL` only after a backfill, and any column removal happens in its own later migration once application code no longer references it. This two-step pattern is mandatory specifically because of Phase 1 §10.2's zero-downtime, multiple-server-instance deployment model — during a rolling deploy, old and new application code run simultaneously against the same database for a window, so a single-step breaking migration would break the old code's queries mid-rollout.
- **Prisma model planning:** each table above maps to exactly one Prisma model; enums map to Prisma `enum` types (giving TypeScript exhaustiveness checking on `auctions.status`/`players.status` handling, Phase 3 §10's DTO-type guarantee extended to enums specifically).

---

## 9. Historical Data, Analytics, Logs, Future Reporting

- **Historical data** is already fully captured by the existing schema (§3) — `bids` and `audit_logs` are immutable ledgers by design, and soft-deleted `auctions`/`teams`/`players` retain their full row data — so no separate "history" table is needed for Phase 1; querying the past is just querying the same tables with `deleted_at`/`status` filters relaxed.
- **Analytics tables (future, Phase 1 §5.3):** when an analytics dashboard is built, the recommendation is **pre-aggregated rollup tables** (e.g., `auction_stats_daily`), populated by the nightly rollup job already named in Phase 3 §10, rather than running aggregate queries against the live transactional tables — this keeps analytics read load from ever competing with live-auction write load, which given Phase 1's "thousands of concurrent users during a live event" requirement is a real risk if not isolated from day one's design.
- **Logs:** `audit_logs` covers business-significant actions (overrides, lifecycle transitions performed manually). Application/infrastructure logs (request traces, errors — Phase 3 §13) are deliberately **not** stored in PostgreSQL at all; they go to a dedicated logging backend, because high-volume operational logs and a transactional financial database have completely different write-volume and query-pattern profiles, and mixing them would degrade the database that purse/bid integrity depends on.

---

## 10. Future Expansion

- **Multi-tenancy (`organizations` table):** addable later as a non-breaking migration — add `organization_id` (nullable initially) to `users` and `auctions`, backfill, then tighten. The current schema's clean `admin_id`-scoping on `auctions` means no existing relationship needs to change shape, only gain an additional scoping column.
- **Multi-sport generalization:** `players.metadata` (jsonb) and `auctions.sport_type`/`rules` already absorb sport-specific variance without a schema change — this was a deliberate design goal of §3.2 and §3.4, not an accident.
- **Super Admin:** `audit_logs.target_type`/`target_id` polymorphic pattern already supports logging platform-level actions once that role exists (§3.7).

---

*End of Phase 4 Database Architecture Document.*
