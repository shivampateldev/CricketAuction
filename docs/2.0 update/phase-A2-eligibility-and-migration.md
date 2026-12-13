# Phase A2 — Eligibility Gate & Migration

**Goal:** Only `eligible` profiles can enter an auction, the admin escape hatch is fully wired, and existing (legacy) player data keeps working.

**Size:** Medium. **Depends on:** A1. **Unlocks:** B.

> A2 is small but important — it's the seam between the profile world (A1) and the auction world (B). Keep it tight.

---

## Scope

**In:** the `eligible` enforcement, escape-hatch UX, legacy-data strategy, optional backfill.
**Out:** the actual auction-form rework (that's B — here we only guarantee the data rules B will rely on).

---

## Backend tasks

1. **Enforce eligibility at the boundary**
   - When attaching a profile to an auction (the changed `POST /auctions/:id/players` in B), the service must reject profiles whose `status ≠ eligible`. Put the check in a shared helper now so B just calls it.
2. **Escape hatch polish**
   - `POST /profiles/:id/force-eligible` accepts optional ratings; if given, store them and set `ratedByAdmin=true`; if omitted, allow eligible with null skills (card shows "unrated"). Decide which — recommended: require at least the ratings so cards aren't blank (see `open-questions.md`).
3. **Legacy compatibility**
   - Confirm the `Player` legacy path (`profileId = null`, admin-typed `name`/`photoUrl`) still reads/writes. Auction results, live auction, and bidding must not require a profile.
4. **Optional backfill script** (`server/prisma/` one-off, like `seed.ts`/`clean.ts`)
   - For each existing `Player`, create a `PlayerProfile` (status `draft`, generated claim code) and set `Player.profileId`. Gated behind a flag; not run automatically.

---

## Frontend tasks

1. **Roster manager**: add a "Force eligible" action on `draft`/`claimed` profiles (organizer), with an inline ratings mini-form.
2. **Status clarity**: badges everywhere — `draft` (grey), `claimed` (blue), `eligible` (green). Show a "self-rated" vs "admin-rated ✓" hint using `ratedByAdmin`.
3. **Readiness view**: on the roster page, a simple counter — "X of Y players eligible" — so the organizer knows if they can start building the auction.

---

## Migration decision (pick one — see `open-questions.md`)

| Option | What happens to old players | When to choose |
|---|---|---|
| **Start clean** (recommended) | Wipe test data; every new player goes through profiles | You're still at ~50%, data is throwaway |
| **Coexist** | Old `Player` rows stay legacy (`profileId` null); new ones use profiles | You have data you care about |
| **Backfill** | Run the script to mint profiles from old players | You want old pools claimable |

Whatever you pick, the code must support **coexist** anyway (legacy path), because the escape hatch also produces profile-less flows.

---

## Files touched (indicative)

```
server/src/features/auction/auction.service.ts       (edit: eligibility helper hook)
server/src/features/profile/profile.service.ts        (edit: force-eligible ratings)
server/prisma/backfillProfiles.ts                      (new, optional)
src/features/roster/*                                   (edit: force-eligible UI, badges, counter)
```

---

## Done when

- [ ] Attaching a non-`eligible` profile to an auction is rejected with a clear error.
- [ ] Force-eligible produces an auction-ready profile and is visibly marked admin-rated.
- [ ] Legacy players (no profile) still work end-to-end (create → bid → sold → results).
- [ ] Roster page shows an accurate "X of Y eligible" readiness count.
- [ ] (If chosen) backfill script mints profiles for existing players without breaking results.

---

## Risks & watch-outs

- **Blank cards:** if you allow eligible-with-null-skills, Phase B cards look empty. Prefer requiring ratings on force-eligible.
- **Don't double-enforce:** put the eligibility check in one shared helper; B and bulk-import both call it, so the rule can't drift.
