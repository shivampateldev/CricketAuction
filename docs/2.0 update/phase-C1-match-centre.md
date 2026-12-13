# Phase C1 — Match Centre (Live Scoreboard)

**Goal:** After the auction, the bought teams play a tournament. An organizer creates fixtures; a live scoreboard (runs/wickets/overs, striker/non-striker/bowler) is updated from a phone and streamed in real time to everyone in the event.

**Size:** Large. **Depends on:** A1 (roles). **Independent of** B — can be built in parallel.

> Hold the line here: **scoreboard only**. No ball-by-ball log, no full scorecard. Those are explicitly deferred so C1 stays shippable.

---

## Scope

**In:** `Tournament` + `Match` + `MatchInnings`, fixture creation, the live scoring panel, the `match:{id}` realtime room, the public scoreboard view.
**Out:** points table + delegated scorer role (C2), ball-by-ball, per-player batting/bowling figures.

For C1, scoring can be organizer-only (the assigned-scorer role lands in C2). This lets you ship a working live match without the extra permission layer.

---

## Backend tasks

1. **Schema**: `Tournament`, `Match`, `MatchInnings` + `TournamentStatus`, `MatchStatus` enums (see [`01-data-model.md`](01-data-model.md) §4–6). Additive `prisma migrate`.
2. **Feature module `features/tournament/`** and **`features/match/`** (each `routes → controller → service → repository`):
   - Tournament: create (from auction), get (+ teams + fixtures), create match.
   - Match: get snapshot, patch (toss/battingFirst/status), start innings, **apply score action**, complete.
3. **Score engine** (`server/src/engines/scoreEngine.ts`, pure/transactional): given current `MatchInnings` + an action (`run`/`wicket`/`extra`/`undo`/`setBatsmen`/`setBowler`), return the new state. Roll `ballsThisOver` 0→5 then increment `oversCompleted`. Keep a small per-innings action stack for `undo`. Pure logic → unit-testable, mirroring `bidEngine`.
4. **Realtime**: add `matchRoom(id) = \`match:${id}\`` and a `match:join` handler in the sockets layer; broadcast `score:update` / `innings:started` / `match:status` / `match:completed` via `realtimeEngine.broadcast(...)` (see [`03-api-and-realtime.md`](03-api-and-realtime.md) §5–6).
5. **Guards**: writes require organizer (C1). Validate team membership (both teams belong to the tournament's auction; A ≠ B).

---

## Frontend tasks

1. **Services** (`src/services/tournaments.js`, `src/services/matches.js`).
2. **Realtime hook** (`src/hooks/useMatchSocket.js`) modeled on `useAuctionSocket`: joins `match:{id}`, hydrates from snapshot, maps events into a store.
3. **Store** (`src/state/liveMatchStore.js`) like `liveAuctionStore`: current innings, score, batsmen/bowler, status.
4. **Organizer — tournament setup** (`src/app/TournamentPage.jsx`): create tournament, add fixtures (pick team A/B, time).
5. **Scoring panel** (`src/features/match/ScoringPanel.jsx`): phone-first big-button UI — `+0/1/2/3/4/6`, `Wicket`, `Wide/No-ball`, `Undo`, set striker/non-striker/bowler, start 2nd innings. Each tap → `POST /matches/:id/score`.
6. **Public scoreboard** (`src/features/match/LiveScoreboard.jsx`): big score/wickets/overs, batsmen + bowler, target/required (2nd innings), reusing clay style + optional sounds.
7. Routes + nav: `/tournament/:id`, `/match/:id/live`, `/match/:id/score`.

---

## Files touched (indicative)

```
server/prisma/schema.prisma                            (edit)
server/src/features/tournament/*, features/match/*      (new)
server/src/engines/scoreEngine.ts                       (new)
server/src/sockets/io.ts, sockets/match.events.ts        (edit/new: match room)
server/src/app.ts                                        (edit: mount routers)
src/services/tournaments.js, src/services/matches.js      (new)
src/hooks/useMatchSocket.js                              (new)
src/state/liveMatchStore.js                              (new)
src/app/TournamentPage.jsx                               (new)
src/features/match/ScoringPanel.jsx, LiveScoreboard.jsx  (new)
src/app/router.jsx                                        (edit)
```

---

## Done when

- [ ] Organizer creates a tournament from an auction and adds fixtures between its teams.
- [ ] Organizer opens a match, starts innings 1, and taps runs/wickets — the scoreboard updates.
- [ ] A second browser on `/match/:id/live` sees updates in real time (via `match:{id}` room).
- [ ] Overs display rolls correctly (…0.5 → 1.0); wickets cap at 10; `undo` reverts the last action.
- [ ] Starting innings 2 sets and shows the target + required runs.
- [ ] Completing a match sets winner + result text and broadcasts it.

---

## Risks & watch-outs

- **Scope creep is the #1 risk.** Every "just also track…" is a step toward ball-by-ball. Log such asks in `open-questions.md` for a later phase; don't build them in C1.
- **In-process nuance:** unlike the auction timer, C1 has no server timer — scoring is user-driven, so no timer-engine concerns.
- **Late joiners:** `match:join` must return a full snapshot so someone opening mid-match sees the current score immediately (mirror the auction's `liveState` hydration).
- **Undo correctness:** keep the action stack small and server-side; never trust the client to compute the reverted state.
