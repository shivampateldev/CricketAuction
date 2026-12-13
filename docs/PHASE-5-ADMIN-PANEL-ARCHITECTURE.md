# AuctionZone — Phase 5 Admin Panel UI Architecture

**Design language:** Stripe-grade information density, Linear-grade speed/keyboard-friendliness, Vercel-grade clean dashboard hierarchy, Clerk-grade clear role/permission affordances. Builds on Phase 2's component library and layouts (`DashboardLayout`). Documentation only — no JSX.

---

## 1. Navigation & Sidebar

A persistent, collapsible left sidebar (Phase 2 §2 `components/Sidebar`), grouped by domain rather than a flat list — mirrors Linear's grouped nav, which scales better than Stripe's deeper nested menus for AuctionZone's smaller page count:

- **Overview** (dashboard home)
- **Auctions** (list → individual auction workspace)
- **Within an auction workspace** (contextual sub-nav, only visible once an auction is selected): Overview, Teams, Players, Live Control, Bid Monitor, History/Results, Audit Log
- **Account**: Profile, Settings, Notifications

The contextual sub-nav appearing only inside a selected auction (rather than every auction's sub-pages being globally listed) keeps the primary sidebar short regardless of how many auctions an Admin has ever created — a deliberate scalability decision for power users running many tournaments over time.

**Top header:** breadcrumb (Auctions / [Auction Name] / Teams), global search (§9), notification bell (§13), profile menu. Sidebar collapses to icon-only on narrower viewports (§16), persisting the user's preference (Phase 2 §6 UI store).

---

## 2. Dashboard (Overview Page)

**Purpose:** answer "what needs my attention" in one glance — the Stripe-homepage pattern (key numbers up top, recent activity below), not a generic welcome screen.

**Components:** Stat cards row (active auctions, total auctions run, total players sold across history, upcoming auctions), a primary "Create Auction" CTA, an Auctions table (recent/active, sortable, status-badged), an Activity Feed widget (§14).

**Actions:** Create auction, jump into any listed auction, view full auction list.

**Permissions:** Admin-only page; a user with no auctions sees an EmptyState illustration + CTA instead of empty stat cards (zero-state is designed deliberately, not just "0" everywhere, which reads as broken rather than new).

**Loading state:** stat cards render as skeletons individually (not the whole page behind one spinner), since they load from independent queries and shouldn't block each other.

---

## 3. Auction Management

**Auction List page**
- **Components:** filterable/searchable Table (status, date range filters — §9), status Badge per row (draft/ready/live/paused/completed, color-coded), row actions menu (open, duplicate-as-template *(future)*, archive).
- **Actions:** Create, open, archive (soft delete — Phase 4 §6).
- **Permissions:** scoped to the logged-in Admin's own auctions only (Phase 1 §4).

**Auction Workspace (per-auction shell)**
- The contextual sub-nav (§1) wraps Overview/Teams/Players/Live Control/Bid Monitor/History/Audit Log — a single persistent header within the workspace shows auction name, status badge, and primary lifecycle actions (Publish / Start / Pause / End), each gated by current status (Phase 3 §7 state machine) and rendered disabled-with-tooltip, not hidden, when illegal — Stripe's pattern of showing why an action isn't available rather than hiding it.
- **Danger actions** (End auction early, Archive, Override a sale) always route through a `ConfirmationDialog`/`AlertDialog` (Phase 2 §6) requiring the Admin to type the auction name or an explicit reason (for overrides — Phase 4 §3.7's required `reason` field surfaces here directly as a mandatory textarea, not optional).

**Auction creation wizard** — documented in full in Phase 2 §11 (`/dashboard/auctions/new`); the Admin Panel's entry point is simply the Dashboard's primary CTA and the Auction List's "Create" button, both routing to the same wizard.

---

## 4. Team Management

**Purpose:** configure teams and assign leaders before/during `draft`/`ready` status; read-only roster view once `live`.

**Components:** Card grid (one card per team — logo/initial avatar, name, purse, leader assignment status) or Table view (toggle, Stripe-style view-density switch), "Add Team" dialog (Form: name, starting purse), leader-assignment dialog (search existing users or invite-by-email *(future)*).

**Actions:** Add/edit/remove team (remove disabled once auction is `live`, enforced both client-side disabled-state and server-side, Phase 3 §17 `DELETE /teams/:teamId` 409 on live auctions), assign/reassign leader.

**Permissions:** Admin-only edit; once `live`, this page becomes read-only even for the Admin (mutating teams mid-auction is not a supported flow — Phase 4 §3.3's purse integrity assumes team composition is frozen during live bidding).

---

## 5. Player Management

**Purpose:** build and curate the player pool pre-auction; monitor status during/after.

**Components:** Data Grid (virtualized, Phase 1 §9.4 — pools can be 100+ rows), per-row status Badge (pending/on_block/sold/unsold), bulk-import Dialog (CSV drop-zone + a Stripe-style import-preview table showing which rows will succeed/fail validation *before* committing — never a blind import), single-player add Form, search + filters (§9).

**Actions:** Add (single/bulk), edit, remove (disabled once `sold` — Phase 4 §3.4), reorder (drag-and-drop sequence when sequential ordering rule is active).

**Permissions:** Admin-only.

---

## 6. Live Auction Screen (Admin Control View)

**Purpose:** the Admin's command console during a live event — distinct from the Team Leader/Viewer live views documented in Phase 2 §11, this is control-oriented, not spectator-oriented.

**Components:** large current-Player card with base price + live current bid, prominent server-synced CountdownTimer, primary controls (Next Player, Pause, End Auction), the Bid Monitor (§7) embedded inline, a compact purse-overview strip across all teams, an Override action (opens the danger-action dialog, §3) for dispute resolution.

**UX decision:** controls are large, high-contrast, and minimally nested — during a live event with an audience watching, the Admin should never need more than one click to reach Pause or Override; this page deliberately sacrifices information density (Stripe's usual density preference) for speed and error-resistance, since misclicks here are publicly visible and hard to walk back.

**Realtime updates:** every figure on this page is socket-driven (Phase 2 §9, Phase 3 §8) — no manual refresh ever required.

**Permissions:** Admin-only; this route is simply unreachable (redirected) for non-Admin roles, who instead land on the Team Leader/Viewer variant of the same `/auction/:id/live` route (Phase 2 §11).

---

## 7. Bid Monitor

**Purpose:** a real-time, append-only log of bids as they happen — the auditable "what just happened" view, both during live bidding (embedded in §6) and as a standalone history browser post-auction.

**Components:** a reverse-chronological list/table (newest bid on top, subtle highlight animation on new entries — not a jarring re-sort), columns: time, player, team, amount, bidder. Paginated (cursor-based, Phase 4 §5) when viewed as history; unpaginated/streaming when live (capped to the most recent N, with "load more" for full history).

**Filters:** by player, by team.

**Permissions:** Admin sees all; the data itself (Phase 1 §4) is also visible to Viewers/Leaders on their own live screen, but this specific dense table view is an Admin Panel page.

---

## 8. Sold Players & Budget Tracking

**Sold Players** — a filtered view of the Player Management Data Grid (§5) scoped to `status = sold`, with sold price and buying team columns added; doubles as the live "results so far" board.

**Budget Tracking** — a dedicated page/widget: per-team remaining purse as a progress-bar-style Card (Vercel-style minimal gauge), sortable by remaining purse or total spent, a warning indicator (color shift) when a team's remaining purse approaches its reserved-minimum threshold (Phase 1 §3.5, Phase 4 §7) — surfaces a budget constraint that would otherwise only be discovered when a bid gets rejected.

---

## 9. Search, Filters, Tables, Pagination

- **Global search** (header, §1): jumps to auctions/players/teams by name — a single Cmd/Ctrl+K-triggerable command palette (Linear's signature pattern), since power-user Admins running recurring tournaments benefit most from keyboard-first navigation.
- **Filters:** consistently rendered as a filter-bar above any Table/Data Grid (status, date range, team), not buried in a modal — Stripe's pattern of always-visible filters over hidden ones, since auction data is frequently filtered during a live event under time pressure.
- **Tables:** consistent column-sort, row-hover actions menu, empty/loading/error states standardized via the shared `Table` component (Phase 2 §6) so every list in the app behaves identically.
- **Pagination:** cursor-based for bid history and audit logs (Phase 4 §5/§9's reasoning carries directly into the UI — these lists grow during exactly the high-concurrency moments where offset pagination misbehaves); simple page-based for smaller, less volatile lists (auction list, team list).

---

## 10. Charts, Cards, Widgets

- **Charts** (Analytics page, §11): spend-per-team bar chart, bid-velocity-over-time line chart (bids per minute through the auction) — both rendered only from the post-completion aggregate, never computed live (Phase 4 §9's separation of analytics from live transactional load applies to the UI's data-fetching too: Analytics queries hit the rollup endpoint, never the live snapshot).
- **Cards:** the base visual unit for stats and team summaries — consistent padding/elevation per the shared `Card` component, never bespoke one-off card markup per page.
- **Widgets:** self-contained, independently-loading dashboard blocks (stat card, activity feed, budget gauge) — each owns its own data-fetching (TanStack Query hook, Phase 2 §9) so one slow widget never blocks the rest of the page from rendering.

---

## 11. Auction History, Analytics, Reports

- **Auction History:** a filtered Auction List (§3) scoped to `completed`, surfaced as its own nav item for quick access to past events without filtering manually each time.
- **Analytics:** charts (§10) + summary stats per auction or aggregated across all of an Admin's auctions (most-contested players, average sale price vs. base price, spend distribution). Explicitly marked **Phase 1.5/2 feature** (Phase 1 §5.2/§5.3) — this page ships with clear "more insights coming" framing from day one rather than being silently absent.
- **Reports:** CSV/PDF export of a completed auction's final results (rosters, spend) — an explicit "Export" action on the Results page (Phase 2 §11), satisfying the sponsor/record-keeping need named in Phase 1 §1.4 (Business Goal G3) without needing a dedicated reporting subsystem yet.

---

## 12. Settings & Profile

**Settings:** account-level preferences (theme — Phase 2 §7, default auction rule templates *(future)*, notification preferences).

**Profile:** name, avatar, email (change-email flow requires re-verification — a security-sensitive action, handled via a confirmation dialog + email confirmation step, not an inline silent edit).

**Permissions:** Self-only (Phase 1 §4's `Self` scope) — every user manages their own profile regardless of role.

---

## 13. Notifications

A header bell icon + dropdown panel listing recent system notifications (future scope per Phase 1 §5.3 — "your team is about to run out of time to bid," "auction starting soon"). For Phase 1, this is scaffolded as an **empty-state-ready component** (the bell exists, the panel shows "No notifications yet" until the notification system ships) rather than omitted entirely, so the eventual feature doesn't require new chrome to be designed in later.

---

## 14. Dialogs, Confirmation Flows, Danger Actions

Three escalating tiers, applied consistently app-wide (Phase 2 §6's `Dialog`/`AlertDialog`):

1. **Plain Dialog** — non-destructive forms (add team, add player).
2. **Confirmation Dialog** — reversible-but-consequential actions (start auction, publish) — single confirm button, plain language ("Start this auction now? Teams will be notified immediately.").
3. **AlertDialog with typed confirmation** — destructive/irreversible actions (end auction early, override a sale, archive) — requires typing the auction/player name or selecting a reason from a required dropdown before the confirm button enables, mirroring Stripe/Vercel's "type to confirm" pattern for the highest-stakes actions in the product.

---

## 15. Activity Feed & Audit Logs

- **Activity Feed** (Dashboard widget, §2): a friendly, human-readable recent-events stream ("Team Alpha bought Rahul for ₹4,200", "Auction 'IEEE SB Cricket Cup' started") — derived from the same underlying events as the Bid Monitor (§7) and `audit_logs` (Phase 4 §3.7), but presented narratively rather than tabular.
- **Audit Log page** (per-auction sub-nav, §1): the literal, structured view of `audit_logs` — actor, action, target, reason, timestamp — built for accountability review (e.g., "who overrode this sale and why"), not for casual browsing. Read-only, Admin-only, no edit/delete actions ever rendered for this page (matching Phase 4 §3.7's immutability).

---

## 16. Loading, Error, Realtime, Accessibility, Responsiveness

- **Loading states:** skeleton components matched to each region's actual layout (§2), never a single full-page spinner for pages with multiple independent data sources.
- **Error handling:** inline error states within the specific widget/table that failed (with a retry action), backed by the feature-level Error Boundaries (Phase 2 §10) for unexpected render failures — a failed Analytics chart never takes down the rest of the Dashboard.
- **Realtime updates:** any page showing live-auction-adjacent data (Live Control, Bid Monitor while an auction is live, Budget Tracking) subscribes via `useAuctionSocket` (Phase 2 §9); all other Admin Panel pages are plain server-state (TanStack Query) and do not hold a socket connection open unnecessarily.
- **Accessibility:** full keyboard navigation (command palette, §9; tab order through tables and dialogs), `aria-live` regions on the Bid Monitor and Live Control countdown (Phase 2 §7), sufficient color contrast on status badges (color is never the only signal — badges always pair color with text/icon, since red/green-only status indicators fail for color-blind users).
- **Responsiveness:** the Admin Panel is designed desktop-first (an organizer configuring a tournament is overwhelmingly on a laptop), but the Live Control screen (§6) and Bid Monitor get explicit mobile layouts, since an Admin may need to manage a live event from a phone walking the venue floor — the one place mobile parity is non-negotiable rather than a "best effort" responsive squeeze.

---

## 17. Future Features (Admin Panel scope)

- Saved filter views / per-Admin custom dashboard widget arrangement (Linear-style).
- Multi-Admin collaboration per auction (co-organizers) — currently single-owner (`admin_id`, Phase 4 §3.2); would need a join-table similar to `auction_participants` extended with admin-tier permissions.
- Audit log diffing UI (visual before/after, not just the raw `metadata` JSON) once override frequency in real usage justifies the investment.
- Organization-level branding/white-labeling on the Admin Panel itself, tied to the future multi-tenancy work (Phase 4 §10).

---

*End of Phase 5 Admin Panel UI Architecture Document.*
