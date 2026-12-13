# 02 — Roles & User Flows

How identity works in 2.0, and the end-to-end journeys the phases must support.

---

## 1. The contextual-roles model

**One account type.** A person registers once (username + password, as today). What they *are* depends on what they do **within a given event**:

| Role | How you get it | Scope |
|---|---|---|
| **Organizer** (`admin`) | You created the auction | That auction/event |
| **Team leader** (`team_leader`) | You claimed a team with its join code | That team, that event |
| **Player** (`player`) | You claimed a player profile with its claim code | Your profile; you can view events you're auctioned into |
| **Viewer** (`viewer`) | You joined with the viewer code | Read-only, that event |
| **Scorer** (`scorer`) | An organizer assigned you to a match (C2) | Scoring that match |

**Where it lives:** the existing `AuctionParticipant.role` already encodes per-event role. 2.0 extends the enum with `player` and `scorer`. The global `User.role` default stops mattering — stop defaulting new signups to `admin`; a fresh account has *no* powers until it creates or claims something.

**Why contextual, not a signup choice:** the same student can be a *player* in the college league, a *team leader* for their department, and an *organizer* of a side tournament — all from one login. A rigid signup-time role can't express that and would force multiple accounts.

### 1.1 What changes in auth
- Registration no longer grants `admin` globally. (See `phase-A1` for the exact change.)
- **Creating an auction** is what makes you its organizer (an `AuctionParticipant` row with `role = admin`, plus `Auction.adminId`). Decide who's allowed to create auctions — recommended default: any registered user can (self-serve), matching today. Documented as an open question if you want to gate it.
- Route guards move from "is this user globally admin?" to "is this user the admin **of this auction/tournament**?" — most `authorize(ROLES.ADMIN)` checks already pair with an ownership check in the service layer, so this is mostly confirming ownership is enforced everywhere.

---

## 2. Flow — Organizer sets up an event

1. Register / log in.
2. **Seed the roster:** create player profiles (name + optional photo). Each gets a **claim code**. Export/share the codes with players.
3. Wait for the onboarding window: players claim + self-rate.
4. **Escape hatch:** for no-shows, force-eligible their profile and rate on their behalf.
5. **Create the auction:** add teams (with leader join codes) + add players by **searching eligible profiles** and setting base prices.
6. Publish → run the live auction (unchanged mechanics).
7. **Create the tournament** from the auction → add fixtures (matches) between teams → assign a scorer to each.
8. On match day, the scorer runs the live scoreboard; everyone watches.

---

## 3. Flow — Player onboarding (the claim)

Mirrors the existing team-leader claim, so the pattern is familiar.

1. Player receives a **claim code** from the organizer.
2. Registers / logs in.
3. Enters the code → the profile's `userId` links to them (`draft → claimed`). A profile can be claimed once.
4. Fills in their **six skill ratings (0–10)** + confirms photo/bio → `claimed → eligible`.
5. From now on they can: edit their own profile, see which auctions they're eligible for / were sold into, and watch live matches.

**Gate:** a profile must be `eligible` before an organizer can add it to an auction. This is the deliberate pre-auction dependency — the escape hatch (§2 step 4) keeps it from blocking event day.

---

## 4. Flow — Team leader (unchanged, richer cards)

1. Claim team via join code (as today).
2. Bid in the live auction — but now player cards show the **profile photo + six skill bars + overall**, so bidding is informed.
3. Later: see their bought squad play in the tournament.

---

## 5. Flow — Scorer (C2)

1. Organizer assigns them to a match (`Match.scorerId`).
2. On match day they open a **phone-friendly scoring panel** for that match.
3. They tap to update runs/wickets/overs, set striker/non-striker/bowler, start the 2nd innings with a target.
4. Every update broadcasts to the `match:{id}` room → all viewers' scoreboards update live.
5. Only the assigned scorer (or the organizer) can write; everyone else is read-only.

---

## 6. Flow — Viewer / everyone in the event

- Watch the auction live (as today).
- Watch any live match: join the `match:{id}` room, see the scoreboard update in real time.
- Browse the points table / fixtures.

---

## 7. Permission matrix (target state)

| Action | Organizer | Player | Team leader | Scorer | Viewer |
|---|---|---|---|---|---|
| Create/seed profiles | ✅ | — | — | — | — |
| Claim a profile | — | ✅ (own) | — | — | — |
| Self-rate skills | — | ✅ (own) | — | — | — |
| Force-eligible / rate on behalf | ✅ | — | — | — | — |
| Build/run auction | ✅ | — | — | — | — |
| Place bids | — | — | ✅ | — | — |
| Create tournament / fixtures | ✅ | — | — | — | — |
| Assign scorer | ✅ | — | — | — | — |
| Update live score | ✅ | — | — | ✅ (assigned match) | — |
| View auction / matches / standings | ✅ | ✅ | ✅ | ✅ | ✅ |

"Own" = only their own profile. All write actions are additionally scoped to the specific event/match, enforced in the service layer via ownership checks (not just a global role).
