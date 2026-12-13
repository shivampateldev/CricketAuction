# Phase B — Profile-Driven Auction

**Goal:** Building an auction means **picking eligible profiles**, not retyping player details. Live auction cards show the profile photo + six skills so leaders bid informed.

**Size:** Medium. **Depends on:** A2. **Unlocks:** richer live auction; nothing blocks on B for C.

---

## Scope

**In:** auction create/edit form rework, the `POST players` API change, skill-rich cards on the live stage and results.
**Out:** any change to bidding mechanics, timers, or the results math — those stay exactly as they are.

---

## Backend tasks

1. **Change `POST /auctions/:auctionId/players`** to accept `{ profileId, basePrice }`:
   - Verify profile `eligible` (shared helper from A2).
   - Snapshot `name` + `photoUrl` from the profile onto the `Player` row (see [`01-data-model.md`](01-data-model.md) §3 for the why).
   - Store `profileId`.
2. **Bulk import** (`/players/bulk-import`): accept `[{ profileId, basePrice }]`.
3. **Player read endpoints**: include profile skills/overall in the response for card rendering (join profile, or return the snapshot + skills). Keep the legacy shape for `profileId = null` rows.
4. Keep the legacy `{ name, basePrice }` acceptance as a fallback (escape hatch / old data).

---

## Frontend tasks

1. **`CreateAuctionForm` rework** (`src/features/auction-setup/components/CreateAuctionForm.jsx`):
   - Replace the free-text player sub-form (name + base price + photo) with a **profile picker**: search eligible profiles (`GET /profiles?status=eligible&search=`), select, set base price.
   - Show selected players as chips/cards with photo + name + overall.
   - Teams section is unchanged. Quick-bid settings (already built) stay.
   - Guard: block submit if a chosen profile is somehow not eligible.
2. **Live auction cards** (`src/features/live-auction/components/PlayerCenterStage.jsx` + team panels):
   - Render `SkillBars` (from A1) + overall on the on-block player and, optionally, a compact skill hint on roster cards.
3. **Results page**: optionally surface skills on sold-player cards.

> Note: this touches `CreateAuctionForm`, which already got the quick-bid buttons and ±10 steppers. Preserve those — only the *players* sub-section changes.

---

## Files touched (indicative)

```
server/src/features/auction/auction.service.ts        (edit: player-from-profile)
server/src/features/player/player.service.ts           (edit: snapshot + include skills)
server/src/validation/player.schema.ts                 (edit: profileId/basePrice)
src/features/auction-setup/components/CreateAuctionForm.jsx   (edit: profile picker)
src/features/live-auction/components/PlayerCenterStage.jsx    (edit: SkillBars)
src/services/auctions.js                               (edit: createPlayer payload)
```

---

## Done when

- [ ] Auction create form adds players by searching + picking eligible profiles; no manual name/photo entry.
- [ ] Base price is still set per player; teams + quick-bid config unchanged.
- [ ] The on-block player card shows photo + six skills + overall from the profile.
- [ ] Legacy/escape-hatch players (no profile) still render via snapshot fields.
- [ ] Bidding, timer, sold/unsold, and results behave identically to 1.x.

---

## Risks & watch-outs

- **Don't regress the auction engine:** B is a data-entry + display change. If you find yourself editing `bidEngine`/`winnerEngine`, stop — that's out of scope.
- **Snapshot vs live:** confirm results read the snapshot, not the live profile, so post-auction profile edits don't rewrite history.
- **Search performance:** index `PlayerProfile.status`; paginate the picker search.
