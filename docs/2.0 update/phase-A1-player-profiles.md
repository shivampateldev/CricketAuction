# Phase A1 — Player Profiles & Claim

**Goal:** Player profiles exist as a first-class entity, an admin can seed them with claim codes, a player can claim one and log in, and a claimed player can self-rate their six skills. Groundwork for contextual roles.

**Size:** Large. **Depends on:** nothing. **Unlocks:** A2, B, and the roles work C1 needs.

> This is the riskiest phase — it introduces a new core entity and touches auth. Do it first and get it solid before anything references profiles.

---

## Scope

**In:** `PlayerProfile` model, claim-code flow, self-rating, `player` role, profile management UI.
**Out (later phases):** eligibility *gating of the auction* (A2), auction form rework (B), any match code (C).

At the end of A1 profiles work standalone, even though the auction form doesn't use them yet.

---

## Backend tasks

1. **Schema** (`server/prisma/schema.prisma`)
   - Add `PlayerProfile` model per [`01-data-model.md`](01-data-model.md) §2.
   - Add `PlayerProfileStatus` enum.
   - Extend `PlatformRole` with `player` (and `scorer` — cheap to add now).
   - `prisma migrate` (additive).

2. **Utilities**
   - Reuse `utils/joinCode.ts` to generate `claimCode` (rename mentally to "code" — same generator).

3. **Feature module `features/profile/`** (`routes → controller → service → repository`)
   - `profile.repository.ts`: `create`, `createMany`, `findById`, `findByClaimCode`, `findByUserId`, `list({ status, search })`, `update`, `setRatings`, `claim(profileId, userId)` (transactional: only if unclaimed).
   - `profile.service.ts`: create/bulk-create (generate codes), `claim` (link user, `draft→claimed`), `setRatings` (owner-only, compute `overallRating`, `claimed→eligible`), `forceEligible` (organizer escape hatch).
   - `profile.controller.ts` + `profile.routes.ts`: endpoints per [`03-api-and-realtime.md`](03-api-and-realtime.md) §1.
   - `validation/profile.schema.ts`: create, ratings (six ints 0–10), claim.
   - Mount router in `app.ts` at `/api/v1/profiles`.

4. **Auth change** (`features/auth/*`)
   - Stop defaulting new users to `admin` globally (see `open-questions.md` for the exact target — recommended: neutral default, powers come from creating/claiming). Keep existing accounts working.

5. **Rate limit** claim endpoint (reuse `middleware/rateLimit`).

---

## Frontend tasks

1. **Services** (`src/services/profiles.js`): create, bulkCreate, list, get, update, claim, setRatings, forceEligible.
2. **Schemas** (`src/schemas/profile.schema.js`): profile form, ratings (six 0–10 sliders/selects), claim code.
3. **Organizer — roster manager** (new page/section, e.g. `src/app/RosterPage.jsx` + `features/roster/`):
   - Create profiles (name + photo via existing `PhotoUploadField`), single and bulk.
   - Table of profiles with `status` badges and their **claim codes** (copy-to-share), reusing the `CreatedAuctionCodes` pattern.
4. **Player — claim + profile**:
   - A "Claim your profile" form (code input) mirroring `JoinLeaderForm`.
   - A profile editor with the **six skill controls (0–10)** + photo/bio; shows Overall (auto).
5. **Skill display component** (`src/components/ui/SkillBars.jsx`): renders the six skills as bars + overall, in the app's clay style. Reused on auction cards in Phase B.
6. Header/nav: surface "My profile" when the logged-in user has a claimed profile.

---

## Files touched (indicative)

```
server/prisma/schema.prisma                         (edit)
server/src/features/profile/*                        (new)
server/src/validation/profile.schema.ts              (new)
server/src/app.ts                                     (edit: mount router)
server/src/features/auth/auth.service.ts              (edit: default role)
src/services/profiles.js                              (new)
src/schemas/profile.schema.js                         (new)
src/app/RosterPage.jsx, src/features/roster/*         (new)
src/components/ui/SkillBars.jsx                        (new)
src/app/router.jsx                                     (edit: routes)
src/components/layout/AppHeader.jsx                    (edit: My profile)
```

---

## Done when

- [ ] Organizer can create profiles (single + bulk) and see/copy each claim code.
- [ ] A different user can claim a profile with its code; a code can't be claimed twice.
- [ ] Claimed player can set six 0–10 skills; Overall computes; status flips to `eligible`.
- [ ] `GET /profiles?status=eligible` returns only eligible ones.
- [ ] Organizer `force-eligible` works and marks `ratedByAdmin`.
- [ ] New signups no longer receive global admin powers; existing accounts unaffected.
- [ ] `SkillBars` renders correctly (ready for Phase B).

---

## Risks & watch-outs

- **Auth change blast radius:** flipping the default role can break route guards that assume everyone is admin. Audit every `authorize(ROLES.ADMIN)` usage and confirm a matching ownership check exists. Ship this behind a careful review.
- **Claim race:** two users submitting the same code at once — do the link in a transaction that checks `userId IS NULL` (row lock), same discipline as the bid engine.
- **Photo size:** profiles reuse the base64/`TEXT` pipeline; keep the 2 MB JSON limit and client-side compression.
- **One-profile-per-user:** enforce the unique `userId` so a person can't claim two profiles.
