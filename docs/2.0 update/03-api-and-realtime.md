# 03 — API & Realtime Reference

Target REST surface and socket events for 2.0. Base path `/api/v1`. All routes authenticated unless noted; the role/ownership guard is in brackets. New feature modules follow the existing `routes → controller → service → repository` layout.

---

## 1. New module — `profile` (`/profiles`)

| Method & path | Guard | Purpose |
|---|---|---|
| `POST /profiles` | organizer | Create a profile shell (name, optional photo). Returns profile + `claimCode`. |
| `POST /profiles/bulk` | organizer | Create many shells at once (paste a roster). Returns profiles + codes. |
| `GET /profiles` | any auth | List profiles. Query: `?status=eligible`, `?search=`, `?mine=true`. |
| `GET /profiles/:id` | any auth | One profile. |
| `PATCH /profiles/:id` | organizer (pre-claim) **or** owner (post-claim) | Edit name/photo/bio. |
| `POST /profiles/claim` | any auth | Body `{ claimCode }`. Links `userId`, `draft→claimed`. |
| `PATCH /profiles/:id/ratings` | owner | Set the six 0–10 skills; when complete, `claimed→eligible`, recompute `overallRating`. |
| `POST /profiles/:id/force-eligible` | organizer | **Escape hatch.** Optionally accepts ratings; sets `ratedByAdmin=true`, `→eligible`. |

**Validation:** skills are integers 0–10; `claimCode` non-empty; a profile can be claimed only if unclaimed; ratings editable only by the owner (or organizer via force-eligible).

---

## 2. Changed — auction player endpoints

| Method & path | Guard | Change |
|---|---|---|
| `POST /auctions/:auctionId/players` | organizer | Body becomes `{ profileId, basePrice }` (was `{ name, basePrice, photoUrl }`). Server verifies the profile is `eligible`, then snapshots `name`/`photoUrl` from it onto the `Player` row. |
| `POST /auctions/:auctionId/players/bulk-import` | organizer | Accept a list of `{ profileId, basePrice }`. |
| `GET /auctions/:auctionId/players` | any auth | Response now includes the profile snapshot + skills for card rendering. |

**Back-compat:** keep accepting the legacy `{ name, basePrice }` shape behind a flag or as a fallback so old clients / the escape-hatch path still work (`profileId` null).

---

## 3. New module — `tournament` (`/tournaments`, nested under auctions)

| Method & path | Guard | Purpose |
|---|---|---|
| `POST /auctions/:auctionId/tournament` | organizer | Create the tournament for an event. |
| `GET /tournaments/:id` | any auth | Tournament + teams + fixtures. |
| `PATCH /tournaments/:id` | organizer | Rename / set status. |
| `GET /tournaments/:id/standings` | any auth | Computed points table. |
| `POST /tournaments/:id/matches` | organizer | Create a fixture `{ teamAId, teamBId, scheduledAt? }`. |

---

## 4. New module — `match` (`/matches`)

| Method & path | Guard | Purpose |
|---|---|---|
| `GET /matches/:id` | any auth | Match + current innings snapshot (also used to hydrate a late socket joiner). |
| `PATCH /matches/:id` | organizer | Assign `scorerId`, set toss/batting-first, status. |
| `POST /matches/:id/innings` | organizer or scorer | Start an innings `{ inningsNo, battingTeamId }`. 2nd innings auto-sets `target`. |
| `POST /matches/:id/score` | organizer or **assigned scorer** | Apply a scoreboard update (see §5). Broadcasts `score:update`. |
| `POST /matches/:id/complete` | organizer or scorer | Close the match, set winner + `resultText`. Broadcasts `match:completed`. |

### 4.1 Scoring guard
Write access to `/score`, `/innings`, `/complete` requires the caller to be **the auction's organizer OR `Match.scorerId`**. Enforce in the service layer, not just a role check.

---

## 5. Score update contract (v1)

Scoring is **REST-driven** (not a high-frequency socket write like bidding). The scorer's phone POSTs a semantic action; the server applies it inside a transaction and broadcasts the new full state.

`POST /matches/:id/score` body — one action per call:
```
{ "action": "run",      "runs": 1 }        // 0..6
{ "action": "wicket" }                       // wickets++, ballsThisOver++
{ "action": "extra",    "kind": "wide" }     // runs++, no ball counted
{ "action": "undo" }                         // revert last action (keep a small action stack)
{ "action": "setBatsmen", "striker": "...", "nonStriker": "..." }
{ "action": "setBowler",  "bowler": "..." }
```
Server updates `MatchInnings` (rolls `ballsThisOver` 0→5 then increments `oversCompleted`), recomputes derived display, and broadcasts. Keep the last N actions per innings to support `undo`.

> Why REST not sockets for scoring: one scorer, a few taps per minute — nothing like concurrent bidding. REST keeps auth/validation simple and reuses the broadcast seam.

---

## 6. Realtime — new `match:{id}` room

Reuses the existing Socket.IO + Redis-adapter setup. Add a match room alongside `auction:{id}`.

### Client → server
| Event | Payload | Notes |
|---|---|---|
| `match:join` | `{ matchId }` | Join the room; server acks with the current match + innings snapshot. |

### Server → clients (broadcast)
| Event | Payload | When |
|---|---|---|
| `match:status` | `{ matchId, status }` | Match goes live / abandoned. |
| `innings:started` | `{ matchId, innings }` | New innings begins (target included for 2nd). |
| `score:update` | `{ matchId, innings }` | Any scoring action — full innings state so clients just replace. |
| `match:completed` | `{ matchId, winnerTeamId, resultText }` | Match ends. |

Emit these from the match service via `realtimeEngine.broadcast(matchRoom(matchId), event, payload)` — services never touch Socket.IO directly, matching the current architecture.

---

## 7. Rate limiting

Reuse the existing Redis rate-limit middleware:
- `POST /profiles/claim` — protect against code guessing (e.g. 20 / 60s / user, like auth).
- `POST /matches/:id/score` — generous (scoring is bursty but single-user), e.g. 120 / 60s.
