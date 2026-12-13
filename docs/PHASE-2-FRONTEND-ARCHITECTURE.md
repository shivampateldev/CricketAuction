# AuctionZone — Phase 2 Frontend Architecture

**Adaptation note:** The source spec (`docs/phase 2`) specifies Next.js 15 + TypeScript. Per explicit user decision, AuctionZone's frontend is **Vite + React + JSX (no TypeScript)**, already scaffolded. This doc keeps every stack piece that's framework-agnostic (Tailwind, shadcn/ui, React Hook Form, Zod, TanStack Query, Zustand, Socket.IO client) and substitutes **React Router v6** for Next.js App Router. Zod still provides full runtime validation; we simply lose compile-time type inference from it, which is consistent with the project's no-TS decision (see Phase 1, §6.3 — Zod schemas already serve as the shared runtime contract).

**SEO trade-off, accepted:** Vite is a pure client-rendered SPA — no SSR/SSG. AuctionZone is an authenticated, behind-a-join-code app, not a marketing site, so this is a non-issue for nearly every screen. The one public-facing page (shareable read-only results, Phase 1 §5.2) will not be search-indexed under this stack; acceptable for Phase 1, revisit only if public discoverability becomes a real goal.

---

## 1. Technology Stack

| Concern | Choice | Reasoning |
|---|---|---|
| Build tool / framework | Vite + React 18 (JS/JSX) | Already decided; fast dev server, no SSR complexity for an internal/auth-gated app |
| Routing | React Router v6 | Standard SPA routing; supports nested layouts and loaders similarly to Next.js App Router's mental model |
| Styling | Tailwind CSS | Utility-first, fast iteration, pairs natively with shadcn/ui |
| Component primitives | shadcn/ui (JS variant — copy-in components, not the CLI's TS templates) | Accessible, unstyled-by-default Radix-based primitives we own and customize, not a black-box library |
| Forms | React Hook Form | Uncontrolled-by-default for performance; minimal re-renders during high-frequency form interaction |
| Validation | Zod | Runtime schema validation; same schemas shared with backend contracts (Phase 1 §6.3) |
| Server state / caching | TanStack Query | Request dedup, caching, background refetch — see Phase 1 §8 |
| Client/global state | Zustand | Minimal global store for auth/user/UI state — see Phase 1 §8 |
| Realtime | Socket.IO client | Matches backend transport (Phase 1 §2.6, §7) |

---

## 2. Folder Structure

```
client/src/
  app/                  → route-level pages (one file per URL), composed from feature components. Named "app" not "pages" to avoid confusion with the Next.js Pages Router concept — this is plain React Router.
  features/             → one folder per domain (auth, auction-setup, live-auction, results, admin) — see Phase 1 §6.2 for the rationale (feature-local components/hooks/services, promote to shared only when reused).
  components/           → shared UI primitives (shadcn-based: Button, Card, Dialog, Table, etc.) + composed shared components (Navbar, Sidebar, Footer).
  layouts/              → role-based shell layouts (DashboardLayout, AuctionLayout, PublicLayout) — wraps page content with the correct nav/sidebar per role, see §4.
  hooks/                → shared cross-feature hooks (useAuth, useSocket, useTheme).
  services/             → API client (TanStack Query hooks per backend resource) + Socket.IO client setup — see Phase 1 §6.2.
  state/                → Zustand stores (auth store, UI store) + the realtime auction store.
  schemas/              → Zod validation schemas, shared shape with backend (Phase 1 §6.3).
  lib/                  → utility functions (cn() class merger, formatters, constants).
  styles/               → Tailwind config, global CSS, theme tokens (light/dark CSS variables).
  router.jsx            → centralized React Router route tree + protected-route wiring.
```

---

## 3. Routing Architecture

React Router v6's `createBrowserRouter` with a centralized route tree in `router.jsx`, mirroring how Next.js's file-based App Router groups layouts — but explicit, since there's no filesystem convention to lean on:

- **Public routes** (no auth required): `/login`, `/register`, `/join/:code`, `/results/:auctionId/public`.
- **Protected routes** (auth required, wrapped in a `<ProtectedRoute>` element that checks the Zustand auth store and redirects to `/login` preserving the intended destination): `/dashboard/*`, `/auction/:id/*`.
- **Role-gated routes**: a `<RequireRole role="admin">` wrapper (composes with `ProtectedRoute`) guards Admin-only pages (auction creation/management). This is the **UX layer only** — the actual security boundary is the backend, per Phase 1 §4.
- Nested routes use React Router's `<Outlet>` to inject role-based layouts (§4) without duplicating shell markup per page.

---

## 4. Role-Based Layouts

| Layout | Used by | Contains |
|---|---|---|
| `DashboardLayout` | Admin | Sidebar (auction list, create auction, settings), top header with profile/notifications |
| `AuctionLayout` | Team Leader, Viewer, Admin (while inside a live auction) | Minimal chrome — maximizes screen space for the live bidding view; a slim header (auction name, connection status, leave button) |
| `PublicLayout` | Unauthenticated visitors (join page, public results) | No sidebar; centered content, AuctionZone branding only |

Layouts are chosen by the route tree (§3), not by conditionally branching inside a shared layout — keeping each layout a small, focused component rather than one giant layout with role-based `if` branches.

---

## 5. Authentication Flow (Frontend Side)

1. Login/register forms (React Hook Form + Zod schema from `schemas/auth.js`) submit to the auth service.
2. On success, the access token is held **in memory only** (Zustand auth store), never localStorage (Phase 1 §3.1 XSS reasoning); refresh token is an httpOnly cookie the browser manages automatically.
3. A TanStack Query–backed `useCurrentUser()` hook (or a one-time bootstrap call) hydrates the auth store on app load by hitting `/auth/me`, so a page refresh doesn't lose session state as long as the refresh-token cookie is valid.
4. An Axios/fetch interceptor in `services/apiClient.js` catches 401s, attempts a silent refresh once, and retries the original request — transparent to feature code.
5. `ProtectedRoute` reads the auth store; while the bootstrap call is in flight, it renders a loading skeleton (not a flash of the login page).

---

## 6. Reusable Components / UI Library

Built on shadcn/ui primitives (owned, copied into `components/ui/`, customized — not an opaque npm dependency, which matters because the live auction screen has bespoke real-time-feedback needs shadcn doesn't ship out of the box):

| Category | Components | Notes |
|---|---|---|
| Layout | Navbar, Sidebar, Header, Footer | Sidebar is collapsible; persisted open/closed state in the UI Zustand store |
| Data display | Table, Data Grid (virtualized — Phase 1 §9.4), Card, Badge, Avatar | Data Grid wraps a virtualization library for player pools/bid history |
| Forms | Input, Select, Checkbox, RadioGroup, FormField (RHF-bound wrapper) | `FormField` standardizes label/error/help-text layout so every form looks consistent without repeating markup |
| Feedback | Dialog, AlertDialog (for destructive confirmations), Toast, Skeleton, EmptyState, ErrorPage | AlertDialog is mandatory for any destructive action (end auction early, remove a team) — never a plain `confirm()` |
| Auction-specific | BidTicker, CountdownTimer, PurseGauge, PlayerCard, SoldBanner | These are feature-local (`features/live-auction/components/`) since they're domain-specific, not generic enough for the shared library |

**Naming convention:** PascalCase, one component per file, filename matches component name exactly (`PurseGauge.jsx` exports `PurseGauge`). Compound components use a dot-folder pattern (`Dialog/Dialog.jsx`, `Dialog/DialogContent.jsx`) only when genuinely composed of multiple sub-parts; otherwise a single file is preferred over premature splitting.

---

## 7. Theme, Responsiveness, Accessibility

- **Theme strategy:** CSS variables for color tokens (`--background`, `--foreground`, `--primary`, etc.) defined once in `styles/theme.css` for both light and dark values; Tailwind's `dark:` variant switches based on a `class` strategy toggled by a `useTheme` hook backed by Zustand + `localStorage` (theme preference is not sensitive, unlike auth tokens, so localStorage is fine here).
- **Typography & spacing:** a constrained Tailwind scale (no arbitrary one-off values like `mt-[13px]`) enforced via lint rule, so visual rhythm stays consistent without a design-review bottleneck.
- **Color system:** semantic tokens (`primary`, `destructive`, `success`, `warning`, `muted`) rather than raw color names in component code, so a future rebrand or per-tenant theming (Phase 1 §1.5 future scope) is a token-file change, not a component rewrite.
- **Icons:** a single icon library (lucide-react) for consistency — no mixing icon sets, which is a common source of visual inconsistency.
- **Responsiveness:** mobile-first Tailwind breakpoints; the live auction screen specifically gets a dedicated compact layout below `md`, since Team Leaders are expected to bid from phones as often as laptops (Phase 1 §1.3).
- **Accessibility:** shadcn/Radix primitives provide keyboard navigation and ARIA semantics by default; the one explicit addition needed is live-region (`aria-live="polite"`) announcements on the bidding screen so screen-reader users get the current-bid updates without needing to re-focus.

---

## 8. Hooks, Utilities, State Management

- **Reusable hooks** (`hooks/`): `useAuth`, `useSocket(auctionId)`, `useTheme`, `useDebounce`, `useMediaQuery`. Feature-specific hooks (`useBidState`, `useAuctionTimer`) live inside their feature folder per Phase 1 §6.2's "promote to shared only when reused" rule.
- **Utility functions** (`lib/`): currency formatting (purse/bid display), date/time formatting, the `cn()` Tailwind class-merge helper, pure functions only — no side effects, fully unit-testable.
- **State management** follows Phase 1 §8 exactly: local (`useState`), global (Zustand — auth, UI), server (TanStack Query — auction config, player pool, history), realtime (a dedicated `useAuctionSocket`-fed store, separate from TanStack Query's cache), form (React Hook Form, feature-scoped).

---

## 9. API & Socket Integration

- **API integration:** one TanStack Query hook per backend resource/operation (e.g., `useAuction(id)`, `useCreateAuction()`, `usePlayerPool(auctionId)`), all routed through a single `apiClient.js` Axios instance (base URL, auth interceptor, error normalization centralized once — Phase 1 §6.2's "one place that knows the backend's contract").
- **Socket integration:** `useSocket(auctionId)` establishes/tears down the room-scoped connection (Phase 1 §3.3, §7) on mount/unmount; raw socket events are translated into store updates inside `services/socket/`, never consumed directly by components (components only read from the realtime store, per Phase 1 §8).
- **Caching strategy:** TanStack Query owns server-state caching (stale-while-revalidate defaults tuned per resource — player pool rarely changes mid-auction so gets a longer stale time; live state bypasses this cache entirely via the socket store).
- **Optimistic UI:** TanStack Query's mutation `onMutate` for REST actions (e.g., assigning a team leader) and a bespoke optimistic-then-reconcile path in the bid-placement hook for socket-based bidding (Phase 1 §3.5, §9.5) — these are two different mechanisms because one is request/response and one is push-based, and forcing both through the same abstraction would be the wrong fit.

---

## 10. Performance & Loading Strategy

- **Suspense strategy:** route-level `React.lazy` + `<Suspense>` boundaries per feature bundle (Phase 1 §9.3 — a Viewer never downloads the auction-creation wizard's code).
- **Skeletons/loading states:** every data-fetching component has a matching skeleton (not a generic spinner) so layout shift is minimized — this matters most on the dashboard and player-pool table, which are the most data-dense screens.
- **Error boundaries:** a top-level boundary catches unhandled render errors and shows a recovery screen (not a blank white page); feature-level boundaries around the live auction screen specifically, so a rendering bug in, say, the results panel doesn't take down the active bidding UI.
- **Image optimization:** since there's no Next.js `<Image>`, player/team photos are pre-resized at upload time (backend concern) and served at the size needed, with `loading="lazy"` and explicit `width`/`height` to prevent layout shift — a deliberate, simpler substitute for framework-level image optimization.
- **Memoization & virtualization:** as specified in Phase 1 §9.4 and §9.6 — applied identically regardless of Next.js vs. Vite, since this is a React-level concern, not a framework one.

---

## 11. Page-Wise Breakdown

| Page | Layout | Key components | Notes |
|---|---|---|---|
| `/login`, `/register` | PublicLayout | Form, FormField, Toast | Redirects to intended destination post-login (§5) |
| `/join/:code` | PublicLayout | Card, Form (name confirm if needed) | Resolves code → auction, then routes into auth or directly into the auction |
| `/dashboard` | DashboardLayout | StatCards, AuctionList table, EmptyState (no auctions yet) | Admin home |
| `/dashboard/auctions/new` | DashboardLayout | Multi-step wizard (Stepper, Form per step, draft autosave) | Phase 1 §3.2 |
| `/dashboard/auctions/:id` | DashboardLayout | Tabs: Overview, Teams, Players, Settings | Admin pre-auction configuration |
| `/auction/:id/live` (Admin variant) | AuctionLayout | PlayerCard, BidTicker, CountdownTimer, full team purse grid, Admin controls (start/pause/end/override) | Phase 1 §3.4–§3.6 |
| `/auction/:id/live` (Team Leader variant) | AuctionLayout | PlayerCard, BidTicker, CountdownTimer, prominent own-team PurseGauge, Bid button | Same route, role-conditional component composition |
| `/auction/:id/live` (Viewer variant) | AuctionLayout | Read-only PlayerCard, BidTicker, leaderboard | No bid controls rendered at all (not just disabled — Phase 1 §4) |
| `/auction/:id/results` | DashboardLayout / PublicLayout (public variant) | Final rosters table per team, spend summary, export | Phase 1 §3.7 |
| `/settings/profile` | DashboardLayout | Form, Avatar upload | |

Each page's component composition pulls exclusively from `components/` (shared) and its own `features/*/components/` (local) — no page contains one-off inline JSX beyond simple layout glue, keeping pages thin and testable composition roots rather than logic containers.

---

*End of Phase 2 Frontend Architecture Document.*
