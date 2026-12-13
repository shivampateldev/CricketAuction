# AuctionZone 2.0 — Implementation Docs

> **Status:** Planning / pre-implementation.
> **Purpose:** The single reference for building AuctionZone 2.0. Read this first, then work phase by phase.
> These docs are written to be *executed* — each phase has scope, tasks, files, and a "done when" checklist.

---

## What 2.0 is

AuctionZone today is **auction-only**: a player is just a row an admin types into the auction form.

2.0 turns it into a **season platform** in three moves:

1. **Player profiles & login** — players own a profile (photo + cricket skills), claimable via a code, so they can log in.
2. **Profile-driven auctions** — the admin references an existing player profile instead of retyping name/photo/skills.
3. **Live match centre** — after the auction, the bought teams play a **tournament** whose matches are **scored live** from a phone and watched in real time by everyone in the event.

The two hardest pieces already exist and get reused: **real username/password auth** and a **Redis-backed Socket.IO real-time layer**.

---

## Locked decisions (from the 2026-07-07 design session)

| Area | Decision |
|---|---|
| **Player identity** | Hybrid **claimable profiles** — admin seeds the roster + per-player claim codes; a player claims a profile to log in and manage it. |
| **Onboarding** | A player must **claim + rate before** they can be added to an auction. **Admin escape hatch:** admin can force a no-show profile eligible (and rate on their behalf). |
| **Skills** | 6 cricket skills — Batting, Bowling, Fielding, Wicket-keeping, Fitness, Captaincy — each **0–10**. Overall = auto-average. **Player self-rated. Display-only** (no auction math). |
| **Auction form** | Admin adds players by **searching eligible profiles**; only sets base price. |
| **Roles** | **Contextual** — one account type; player/organizer/team-leader/scorer are roles you take *per event*, not a signup choice. |
| **Match module** | A **Tournament** that references the auction's teams + bought squads; **fixtures + points table**; **admin-assigned scorer** per match. |
| **Scoring depth** | **v1 = live scoreboard** (runs/wickets/overs, striker/non-striker/bowler, 2nd-innings target). Designed to grow into ball-by-ball later. |

---

## The docs in this folder

| Doc | What it covers |
|---|---|
| [`01-data-model.md`](01-data-model.md) | Every new/changed entity, enum, and relationship. The source of truth for the schema. |
| [`02-roles-and-flows.md`](02-roles-and-flows.md) | The contextual-roles model and the end-to-end user journeys. |
| [`03-api-and-realtime.md`](03-api-and-realtime.md) | New/changed REST endpoints and the new match socket room + events. |
| [`phase-A1-player-profiles.md`](phase-A1-player-profiles.md) | Profiles + claim-code flow + self-rating + roles groundwork. |
| [`phase-A2-eligibility-and-migration.md`](phase-A2-eligibility-and-migration.md) | Eligibility gate, admin escape hatch, migrating existing players. |
| [`phase-B-profile-driven-auction.md`](phase-B-profile-driven-auction.md) | Rework the auction form to reference profiles. |
| [`phase-C1-match-centre.md`](phase-C1-match-centre.md) | Tournament + matches + live scoreboard + realtime. |
| [`phase-C2-points-and-scorer.md`](phase-C2-points-and-scorer.md) | Points table + assigned-scorer role + 2nd-innings/target logic. |
| [`open-questions.md`](open-questions.md) | Decisions deliberately deferred, with a recommendation for each. |

---

## Phase roadmap & order

```
A1 ─▶ A2 ─▶ B          (identity + auction rework — share the auth work, do together)
                └─▶ C1 ─▶ C2   (match centre — independent, can start any time after A1)
```

| Phase | Goal | Size | Depends on |
|---|---|---|---|
| **A1** | Player profiles exist and are claimable; players can log in and self-rate | **L** | — |
| **A2** | Only eligible profiles are auctionable; old data migrated | **M** | A1 |
| **B** | Auction form references profiles instead of retyping | **M** | A2 |
| **C1** | Tournament + live scoreboard streaming to viewers | **L** | A1 (roles) |
| **C2** | Points table + delegated scorer + target logic | **M** | C1 |

**Recommended sequence:** A1 → A2 → B → C1 → C2. C1 only needs the roles work from A1, so it can be pulled forward if you want a self-contained win first.

---

## Conventions these docs assume

- Backend stays **layered feature modules** (`routes → controller → service → repository`) with **engines** for pure/transactional domain logic, exactly as today.
- Prisma models use `camelCase` fields mapped to `snake_case` columns; every table carries `createdAt/updatedAt/deletedAt` + audit columns like the existing ones.
- Photos continue as compressed base64 in Postgres `TEXT` (client-side canvas compression), matching the current player/leader photo pipeline.
- Realtime is broadcast-only from services via `realtimeEngine.broadcast(...)`; rooms are namespaced (`auction:{id}`, new: `match:{id}`).
- Money stays `Decimal(12,2)`. Skill scores are plain small integers (0–10).

---

## How to use these docs

1. Read this README + `01-data-model.md` + `02-roles-and-flows.md` once, end to end.
2. Pick the current phase doc. Do the tasks top-down.
3. Treat each phase's **"Done when"** checklist as the definition of complete before moving on.
4. When a deferred decision blocks you, check `open-questions.md` — it has a recommended default so you're never stuck.
