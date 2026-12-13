# Open Questions

Decisions deliberately deferred. Each has a **recommended default** so implementation is never blocked — if you don't decide, build the default and move on.

| # | Question | Options | Recommended default | Decide by |
|---|---|---|---|---|
| 1 | **Who can create auctions** now that signup no longer grants global admin? | (a) Any registered user (self-serve, like today) · (b) Invite/approval only | **(a) Any registered user** — keeps the zero-setup adoption goal | Phase A1 |
| 2 | **Force-eligible with no ratings?** Can an admin mark a profile eligible without any skill scores? | (a) Require ratings on force-eligible · (b) Allow null skills, card shows "unrated" | **(a) Require ratings** — avoids blank auction cards | Phase A2 |
| 3 | **Legacy player data** | (a) Start clean · (b) Coexist · (c) Backfill profiles | **(a) Start clean** while ~50% and data is throwaway (code still supports coexist) | Phase A2 |
| 4 | **Self-rating trust** — players inflating their own scores | (a) Nothing · (b) Admin "verified ✓" badge · (c) Admin can override | **(b) Verified badge** (cheap; `ratedByAdmin` already exists) | Post-A1, cosmetic |
| 5 | **One tournament per auction?** | (a) One (unique `auctionId`) · (b) Many | **(a) One** for v1; relax later if needed | Phase C1 |
| 6 | **Abandoned match points** | (a) No points · (b) No-result = 1 each | **(b) 1 each** (standard cricket) | Phase C2 |
| 7 | **Points-table tie-breakers** | (a) Points only · (b) + NRR · (c) + head-to-head | **(a) Points only** for v1 | Phase C2 |
| 8 | **Playoffs / final** on top of the league | (a) League only · (b) + knockout bracket | **(a) League only** v1; bracket is a future phase | Future |
| 9 | **Notifications** (claim reminders, "you were sold", "match starting") | (a) None · (b) In-app · (c) Email/WhatsApp | **(a) None** in 2.0 core; revisit after C2 | Future |
| 10 | **Ball-by-ball scoring** (per-delivery log, full scorecard, per-player figures) | (a) Defer · (b) Build in C | **(a) Defer** — explicitly out of 2.0; the `MatchInnings` design leaves room to add it as a derived cache later | Future |
| 11 | **Structured batsmen/bowler** (link `MatchInnings` striker/bowler to profiles vs free text) | (a) Free text (v1) · (b) Profile links | **(a) Free text** v1; upgrade with ball-by-ball | Future |

---

## How to use this list

- When a phase doc says "see `open-questions.md`," it means: build the **recommended default** unless the user has explicitly chosen otherwise.
- If you make a different call, update this file with the decision and date so the docs stay the source of truth.
- Items marked **Future** are out of scope for 2.0 — capture new scope-creep asks here rather than expanding a live phase.
