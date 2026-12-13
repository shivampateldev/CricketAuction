# Phase C2 — Points Table & Delegated Scorer

**Goal:** Turn standalone matches into a real league — a points table that updates as matches complete — and let the organizer delegate live scoring to an assigned scorer per match.

**Size:** Medium. **Depends on:** C1.

---

## Scope

**In:** computed standings, the `scorer` role/assignment, scorer-scoped write permission, 2nd-innings/target finalization polish.
**Out:** playoffs/brackets, net run rate, ball-by-ball (all deferred — see `open-questions.md`).

---

## Backend tasks

1. **Standings** (`GET /tournaments/:id/standings`)
   - Compute from completed matches: Played / Won / Lost / Tied, Points (win 2, tie/no-result 1, loss 0). Sort by points.
   - Derive on read (no table). If it gets slow, add a `TournamentStanding` cache — additive.
2. **Scorer assignment**
   - `PATCH /matches/:id` sets `scorerId` (organizer only). The assigned user is added as an `AuctionParticipant` with role `scorer` if not already in the event, so they can access it.
3. **Scoped write permission**
   - Update the C1 write guard from "organizer only" to "**organizer OR `Match.scorerId`**", enforced in the match service. Everyone else stays read-only.
4. **Result finalization**
   - On `complete`, compute `winnerTeamId` + `resultText` from the two innings (e.g. "won by N runs" / "won by N wickets"), validate the 2nd innings against `target`.

---

## Frontend tasks

1. **Standings view** (`src/features/tournament/StandingsTable.jsx`): points table on the tournament page, auto-refreshed when a match completes (invalidate query on `match:completed`).
2. **Assign scorer** UI on each fixture (organizer): pick a user (search by username), show who's assigned.
3. **Scorer entry point**: a "Matches I'm scoring" list for scorers; the scoring panel (C1) becomes reachable by the assigned scorer, not just the organizer.
4. **Result display**: show `resultText` + winner on completed matches and in the fixtures list.

---

## Files touched (indicative)

```
server/src/features/tournament/tournament.service.ts    (edit: standings)
server/src/features/match/match.service.ts               (edit: scorer guard, result calc)
server/src/features/match/match.routes.ts                (edit: assignment guard)
src/features/tournament/StandingsTable.jsx               (new)
src/features/match/*                                      (edit: assign scorer, scorer list)
```

---

## Done when

- [ ] Completing matches updates the points table with correct W/L/T and points.
- [ ] Organizer can assign a scorer to a match; that user gains scoring access to only that match.
- [ ] A non-assigned, non-organizer user cannot POST score updates (403).
- [ ] Match completion produces a correct winner + human-readable result, validated against the target.
- [ ] Standings refresh live when a match completes.

---

## Risks & watch-outs

- **Permission gaps:** the scorer guard must be per-match, not a blanket `scorer` role — a scorer for match X must not be able to score match Y. Enforce with `Match.scorerId === user.id` in the service.
- **Tie-break creep:** NRR, head-to-head, playoffs are all tempting. Keep v1 to points-only sorting; log the rest for later.
- **Standings consistency:** since it's derived, make sure "completed" is the single source — an abandoned match must not award points unless you decide it's a no-result (1 point each). Confirm the rule in `open-questions.md`.
