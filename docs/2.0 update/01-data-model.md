# 01 — Data Model

Everything schema-related for 2.0. Sketches are Prisma-flavored pseudocode — field names are `camelCase`, mapped to `snake_case` columns (same as the existing schema). Every new table also gets the standard `createdAt / updatedAt / deletedAt` + `createdById / updatedById / deletedById` columns; they're omitted below for brevity.

---

## 1. Enums

### 1.1 `PlatformRole` (extend existing)
Existing: `admin`, `team_leader`, `viewer`. **Add:** `player`, `scorer`.
These are the roles a user can hold **within an event** via `AuctionParticipant.role` — not a global identity (see [`02-roles-and-flows.md`](02-roles-and-flows.md)).

### 1.2 `PlayerProfileStatus` (new)
```
draft     → admin-created shell; no linked user, no ratings
claimed   → a user has claimed it, but ratings not complete
eligible  → ratings complete (self-rated OR admin escape-hatch); can be added to auctions
```
> This refines the earlier 4-state sketch (`draft→claimed→rated→eligible`) down to 3. "Rated" isn't its own state — completing the ratings is the transition into `eligible`. The admin escape hatch jumps `draft → eligible` directly.

### 1.3 `TournamentStatus` (new)
```
setup → active → completed
```

### 1.4 `MatchStatus` (new)
```
scheduled → live → completed        (+ abandoned as a terminal side-state)
```

---

## 2. New entity — `PlayerProfile`

The global, reusable identity for a cricketer. Independent of any auction. Optionally linked to a `User` once claimed.

| Field | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `userId` | uuid? FK→users, **unique** | Null until claimed. One user ↔ at most one profile. |
| `displayName` | string | Shown everywhere. Editable by admin (pre-claim) / player (post-claim). |
| `photoUrl` | text? | Base64 compressed image, same pipeline as today. |
| `battingSkill` | int? | 0–10 |
| `bowlingSkill` | int? | 0–10 |
| `fieldingSkill` | int? | 0–10 |
| `keepingSkill` | int? | 0–10 |
| `fitnessSkill` | int? | 0–10 |
| `captaincySkill` | int? | 0–10 |
| `overallRating` | float? | Cached average of the six skills; recomputed on any rating write. |
| `bio` | string? | Optional short blurb. |
| `claimCode` | string, **unique** | Per-profile code the admin shares. Same idea as `Team.joinCode`. |
| `status` | PlayerProfileStatus | Default `draft`. |
| `ratedByAdmin` | boolean | Default false. True when the escape hatch was used, so you can show a "not self-rated" hint. |

**Rules**
- Skills are nullable until rated; when all six are set (or admin forces), `status → eligible` and `overallRating` is computed.
- `userId` is set atomically during claim; a profile can only be claimed once.
- Soft-deletable; deleting a profile must not orphan historical `Player`/sale rows (see §3).

**Indexes:** `status` (list eligible profiles fast), unique on `userId`, unique on `claimCode`.

---

## 3. Changed entity — `Player` (auction pool entry)

Today `Player` holds its own `name`, `basePrice`, `photoUrl`, `metadata`. In 2.0 it becomes primarily a **link** from an auction to a profile, plus auction-specific data.

**Add:**
| Field | Type | Notes |
|---|---|---|
| `profileId` | uuid? FK→player_profiles | The referenced identity. Nullable for legacy/escape-hatch rows. |

**Keep (unchanged):** `basePrice`, `status`, `currentBid*`, `soldTo*`, `soldPrice`, `sequenceOrder`, bids relation.

**Keep but reinterpret:** `name`, `photoUrl`, `metadata`.
- If `profileId` is set → these are a **snapshot taken at add-time** (name/photo copied from the profile). Display reads them; this keeps results stable even if the profile later changes, and avoids a join on every auction render.
- If `profileId` is null → legacy behavior (admin-typed values). This is what makes migration and the escape hatch painless.

> **Why snapshot instead of always reading live?** Auctions are historical records. If a player renames themselves after being sold, the results page for last season shouldn't silently change. Snapshot name/photo at add-time; the *live* profile is only the source when building/browsing.

**New rule:** you can only attach a `profileId` whose profile `status = eligible`.

---

## 4. New entity — `Tournament`

The competition the bought teams play. Belongs to one auction (the "event"), so it inherits that auction's teams.

| Field | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `auctionId` | uuid FK→auctions | The event. Teams come from `auction.teams`. |
| `name` | string | e.g. "IEEE SB Cricket Cup — League". |
| `status` | TournamentStatus | Default `setup`. |

One auction → at most one tournament for v1 (enforce unique `auctionId`, relax later if needed).

---

## 5. New entity — `Match`

One fixture between two of the tournament's teams.

| Field | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `tournamentId` | uuid FK→tournaments | |
| `teamAId` | uuid FK→teams | |
| `teamBId` | uuid FK→teams | Must differ from A; both must belong to the tournament's auction. |
| `scorerId` | uuid? FK→users | The assigned scorer (C2). Null until assigned. |
| `status` | MatchStatus | Default `scheduled`. |
| `scheduledAt` | datetime? | Optional fixture time. |
| `tossWinnerTeamId` | uuid? | |
| `battingFirstTeamId` | uuid? | Set when play starts. |
| `winnerTeamId` | uuid? | Set on completion. |
| `resultText` | string? | e.g. "Team A won by 5 wickets". |

**Indexes:** `tournamentId`, `scorerId`.

---

## 6. New entity — `MatchInnings` (v1 live score)

The live scoreboard state. One row per innings (max 2 for v1).

| Field | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `matchId` | uuid FK→matches | |
| `inningsNo` | int | 1 or 2. |
| `battingTeamId` | uuid FK→teams | |
| `bowlingTeamId` | uuid FK→teams | |
| `runs` | int | Default 0. |
| `wickets` | int | Default 0 (0–10). |
| `oversCompleted` | int | Default 0. |
| `ballsThisOver` | int | 0–5. Display overs = `oversCompleted.ballsThisOver`. |
| `target` | int? | Set on the 2nd innings (1st-innings runs + 1). |
| `strikerName` | string? | v1 keeps batsmen/bowler as free text (or profile names). Structured player links are a later upgrade. |
| `nonStrikerName` | string? | |
| `bowlerName` | string? | |
| `closed` | boolean | Default false; true when the innings ends. |

**Unique:** (`matchId`, `inningsNo`).

> **Why store denormalized runs/wickets/overs instead of deriving from balls?** v1 is scoreboard-only — there are no ball records to derive from. When ball-by-ball lands later, these become a cache derived from the ball log (mirroring how `Team.remainingPurse` caches bid history today).

---

## 7. Points table — derived, not stored (v1)

No table. Compute standings on read from completed matches in the tournament:

- Played / Won / Lost / Tied per team.
- Points: **win = 2, tie/no-result = 1, loss = 0** (configurable later).
- Sort by points, then (later) net run rate.

If read performance ever matters, materialize into a `TournamentStanding` cache table — additive, no redesign.

---

## 8. Relationship summary

```
User ─1:0..1─ PlayerProfile ─0..1:N─ Player (auction entry) ─N:1─ Auction ─1:0..1─ Tournament ─1:N─ Match ─1:1..2─ MatchInnings
User ─(scorerId)─ Match
Auction ─1:N─ Team ─(teamA/teamB, batting/bowling)─ Match / MatchInnings
```

- A **User** may own one **PlayerProfile** (claimed) and separately be an organizer/leader/scorer elsewhere — roles are contextual.
- A **PlayerProfile** can appear in many auctions over time (many `Player` rows), but each `Player` row belongs to exactly one auction.
- A **Tournament** reuses the **Team**s already created for its auction — no new team entity.

---

## 9. Migration notes (detail in `phase-A2`)

- Existing `Player` rows have `profileId = null` and keep working via the legacy-fields path — nothing breaks on day one.
- No data backfill is strictly required. Optional: generate a `PlayerProfile` from each existing `Player` if you want old pools to become claimable.
- Adding `player`/`scorer` to the `PlatformRole` enum is an additive migration.
- All new tables and the `Player.profileId` column are additive — a single `prisma migrate` with no destructive changes.
