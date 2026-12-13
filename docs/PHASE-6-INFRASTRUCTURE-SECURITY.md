# AuctionZone — Phase 6 Infrastructure, Security & DevOps Architecture

**Stack:** NeonDB (PostgreSQL), Vercel (frontend), Railway (backend + Socket.IO), GitHub + GitHub Actions, Cloudflare. Documentation only — no deployment scripts, no YAML.

---

## 1. Deployment Architecture

| Layer | Platform | Why |
|---|---|---|
| Frontend (Vite SPA) | **Vercel** | Static build output, global edge CDN, zero-config preview deployments per PR — ideal for a client-rendered SPA with no SSR needs (Phase 2's accepted trade-off) |
| Backend (Express + Socket.IO) | **Railway** | Long-lived WebSocket connections need a persistent process, not a serverless function — Vercel's serverless functions are the wrong fit for Socket.IO (connection lifetime mismatch with function timeouts); Railway runs the backend as a standard always-on container with easy horizontal scaling (Phase 1 §10.2) |
| Database | **NeonDB** | Serverless PostgreSQL with branching — a Neon database branch per pull request mirrors Vercel's preview-deploy model, letting a PR's frontend, backend, *and* database all be previewed together in an isolated, disposable environment |
| Redis | Railway-hosted Redis add-on (or Upstash) | Co-located with the backend for lowest latency to the hot path it serves (Phase 1 §2.8) |
| DNS / Edge / DDoS | **Cloudflare** | Sits in front of both Vercel and Railway's custom domains — proxies traffic, terminates/enforces HTTPS, provides DDoS mitigation and rate-limiting at the edge before traffic even reaches application infrastructure |

```
Browser
  → Cloudflare (DNS, SSL, DDoS/edge rate limiting)
      → Vercel (static frontend, app.auctionzone.app)
      → Railway (API + Socket.IO, api.auctionzone.app)
          → NeonDB (Postgres)
          → Redis
```

Two distinct origins behind one Cloudflare zone (frontend subdomain, API subdomain) — chosen over a single combined origin because it lets the frontend and backend deploy, scale, and roll back **completely independently**, which matters given how different their release cadence is (frontend: frequent UI tweaks; backend: more conservative, since a bad backend deploy risks an in-progress live auction).

---

## 2. Development & Production Environments

| Environment | Frontend | Backend | Database | Purpose |
|---|---|---|---|---|
| **Local** | Vite dev server | Local Express process (ts-node-dev/tsx watch) | Local Postgres (Docker) or a dedicated Neon dev branch | Fast iteration, no shared state with anyone else |
| **Preview** (per PR) | Vercel preview deployment | Railway preview environment (or a shared staging backend pointed at a Neon PR branch — see §6) | Neon branch created per PR | Reviewers and the PR author test the exact change in isolation before merge |
| **Staging** | Vercel (staging alias) | Railway (staging service) | Neon staging branch | Final pre-production check on `main`, mirrors production config |
| **Production** | Vercel (production) | Railway (production service, multiple instances) | Neon production (primary + read replica, Phase 1 §10.3) | Live traffic |

This four-tier setup directly supports Phase 3 §17's CI/CD safety requirement: nothing reaches production without first existing, working, and being reviewed in an isolated preview environment.

---

## 3. Environment Variables & Secrets Management

- **Local:** `.env` files, gitignored, documented via `.env.example` (Phase 1 §11.4) — never committed.
- **Preview/Staging/Production:** stored in each platform's native secret store (Vercel Environment Variables, Railway Variables) — never in the repository, never in GitHub Actions YAML in plaintext. GitHub Actions secrets (used only for deploy-trigger credentials, not application secrets) are stored in GitHub's encrypted Secrets store, scoped to the specific environment (`production` GitHub Environment requires manual approval to use its secrets — see §5).
- **Secret rotation:** JWT signing secrets and database credentials are rotatable without a code change (read from env at boot, Phase 3 §14); rotation is a platform-config change followed by a rolling restart, not a deploy.
- **Principle of least exposure:** the frontend (Vercel) only ever receives `VITE_`-prefixed public env vars (API base URL, public keys) — no secret with backend/database access is ever placed in a variable reachable by client-side bundled code, since anything in a Vite `VITE_*` var is shipped to the browser in plaintext.

---

## 4. Version Control, Git Flow, Branch Strategy

- **Trunk-based development** off `main`, with short-lived feature branches (`feat/...`, `fix/...`, matching Phase 1 §11.2's Conventional Commits prefixes) — chosen over long-lived `develop`/`release` branches because AuctionZone's deploy cadence (Vercel/Railway both deploy `main` continuously to staging) doesn't benefit from Git-Flow's heavier branching, which exists to solve a release-train problem this project doesn't have.
- **Branch protection on `main`:** requires passing CI (§5), at least one review approval, and no direct pushes.
- **Release strategy:** every merge to `main` auto-deploys to staging; production deployment is a **manual promotion** of a specific, already-staging-verified commit (Phase 1 §11.7) — implemented as a GitHub Actions workflow gated by a GitHub Environment protection rule requiring manual approval, never an automatic `main`-merge-to-prod pipeline, for exactly the live-event-safety reason Phase 1 §11.7 explains.

---

## 5. CI/CD (GitHub Actions)

| Trigger | Pipeline |
|---|---|
| Pull request opened/updated | Install → lint → typecheck → unit tests → integration tests → build (frontend + backend) → Vercel preview deploy + Railway preview deploy + Neon branch creation |
| Merge to `main` | Same checks → deploy to staging (frontend + backend), run Prisma migrations against the staging Neon branch (§6) |
| Manual promotion (approved in GitHub Environments UI) | Deploy the approved staging commit's build artifacts to production; run Prisma migrations against production Neon (§6) — **migrations always run as a separate, logged step before the new application code goes live**, never bundled invisibly inside app boot |

CI failing any step blocks merge (branch protection, §4) — this is a hard merge requirement, not advisory, consistent with Phase 1 §11.6 treating tests as a release gate rather than best-effort.

---

## 6. Database Deployment & Prisma Migration Strategy

- NeonDB's **branching** model means each PR can get its own isolated database branch (copy-on-write from `main`'s data, near-instant to create) — Prisma Migrate runs against that branch as part of the PR pipeline (§5), so a migration's correctness (and any data-shape assumptions the PR's code makes) is verified before merge, not discovered in staging.
- **Migration execution is always a distinct, observable CI step** — `prisma migrate deploy` (the non-interactive, production-safe command, as opposed to `migrate dev`) — run before the new backend build starts receiving traffic, with the additive-first discipline from Phase 4 §8 strictly enforced so a rolling Railway deploy (multiple instances, old and new code briefly coexisting) never breaks against the schema mid-rollout.
- **Rollback:** because NeonDB branches are cheap, a pre-migration branch snapshot is implicitly available for fast recovery; application-level rollback is a redeploy of the previous build artifact (Vercel/Railway both retain prior deployments for instant rollback) paired with, if necessary, a forward-fix migration — Postgres migrations are treated as forward-only in production (no automated "undo migration" tooling), matching standard Prisma practice.

---

## 7. Monitoring, Logging, Alerts, Health Checks, Observability

- **Health checks:** Railway polls the backend's `/health` and `/health/ready` endpoints (Phase 3 §13) to know when an instance is safe to route traffic to and when to restart a stuck one.
- **Logging:** structured JSON logs (Phase 3 §13) shipped from Railway to a log aggregation service; Vercel's own deployment/function logs cover the frontend build/runtime side.
- **Metrics:** application metrics (bid-processing latency, active socket connections, request latency) exported to a metrics backend — bid-processing latency remains the single most important number in the entire system (Phase 3 §13), since it's the most direct proxy for "is the live auction experience good right now."
- **Alerts:** threshold-based alerts on elevated error rate, health-check failures, and bid-processing latency breaching its target — routed to the team's notification channel; alerting is tuned toward **live-event windows specifically** (an Admin's "auction starts in 10 minutes" is effectively a scheduled high-stakes window worth being more vigilant during, even without literally implementing time-aware alert thresholds in Phase 1 scope).
- **Audit logs:** already covered as an application-data concern (Phase 4 §3.7) — referenced here only to note it is *not* a substitute for infrastructure-level observability; the two serve different audiences (business/dispute review vs. engineering incident response).

---

## 8. Security

### Transport & Edge
- **SSL/HTTPS:** enforced everywhere via Cloudflare (edge termination) and Vercel/Railway's own automatic HTTPS — HTTP requests are redirected, never served.
- **CORS:** the backend's `CORS_ALLOWED_ORIGINS` (Phase 3 §14) is an explicit allow-list containing only the known Vercel production/staging/preview domains and the local dev origin — never a wildcard in any non-local environment.
- **Helmet:** standard secure-header middleware (`X-Content-Type-Options`, `X-Frame-Options`/frame-ancestors, HSTS, etc.) applied to every Express response.

### Application
- **JWT security:** short-lived access tokens, rotated refresh tokens with theft detection (Phase 3 §4) — signing secrets are environment-specific (a staging secret can never validate a production-issued token), preventing any cross-environment token replay.
- **RBAC:** enforced server-side at the service layer (Phase 1 §4, Phase 3 §4's `can(user, action, resource)`), never trusted from client-asserted role claims beyond what the JWT itself carries (and the JWT is server-signed, so it cannot be forged).
- **Input validation:** Zod schemas at every API/socket boundary (Phase 3 §2) — the first and primary defense against malformed/malicious input.
- **XSS protection:** React's default JSX escaping is the primary defense; the access token is held in memory, never `localStorage` (Phase 2 §5), specifically to limit what an XSS payload could exfiltrate even if one slipped through.
- **CSRF:** the refresh-token cookie is `httpOnly`, `secure`, and `SameSite=Strict` (or `Lax` if cross-subdomain redirects require it) — combined with the access token being sent via `Authorization` header (not a cookie) for actual API calls, which sidesteps classic CSRF entirely for state-changing requests, since CSRF exploits cookie-based *automatic* credential attachment, and the bearer token is not automatically attached by the browser.
- **SQL injection prevention:** Prisma's parameterized queries by construction (Phase 3 §12) — no raw string-built SQL anywhere, enforced by lint rule.
- **Rate limiting:** Redis-backed, per-route, tightest on auth and bid-placement endpoints (Phase 3 §11), with an additional coarser layer at Cloudflare's edge as a first line of defense against volumetric abuse before it even reaches Railway.

---

## 9. Backup Strategy & Disaster Recovery

- **Database:** NeonDB's continuous backup/point-in-time-restore covers accidental data loss; combined with the branch-based migration safety net (§6).
- **Disaster recovery priorities, in order:** (1) database durability — the financial/audit record is the single most irreplaceable asset (Business Goal G3), (2) ability to redeploy the application tier from the last known-good build (trivial — Vercel/Railway both keep deployment history), (3) Redis is treated as fully disposable (Phase 1 §2.8's "Redis is speed, not truth") — a Redis outage degrades live-auction performance but loses no data that Postgres doesn't already have or that can't be quickly rebuilt from it.
- **RTO/RPO mindset:** because Redis state is rebuildable and the database has point-in-time recovery, the realistic worst-case recovery path is "redeploy app, Redis cache repopulates from Postgres on first reads" — there is no scenario requiring a from-scratch data reconstruction.

---

## 10. Scaling, Redis Planning, CDN, File Storage

- **Scaling:** directly implements Phase 1 §10 — Railway backend instances scale horizontally behind its built-in load balancing; NeonDB read replicas absorb read-heavy spectator load; Socket.IO's Redis adapter (Phase 1 §2.6) is what makes multiple Railway instances correctness-safe for real-time broadcast, not just a performance nice-to-have.
- **Redis planning:** starts as a single managed instance; the documented upgrade path (only taken if/when throughput demands it, per Phase 1 §10.3) is Redis Cluster/sharding — not provisioned upfront, since premature clustering adds operational complexity Phase 1's scale doesn't yet need.
- **CDN:** Cloudflare in front of Vercel's already-global edge network provides a second layer of caching/acceleration for static assets and adds DDoS absorption Vercel alone doesn't provide at the DNS/network level.
- **File storage:** player/team photo uploads go to an S3-compatible object store (Phase 3 §12) — not Railway's or Vercel's local filesystem, both of which are unsuitable for persistent file storage in a stateless, horizontally-scaled, ephemeral-container deployment model.

---

## 11. Future Kubernetes Migration

Railway's container model is intentionally treated as a stepping stone, not a permanent ceiling: if AuctionZone's backend ever needs scheduling sophistication Railway doesn't offer (custom autoscaling policies, multi-region active-active, the eventual microservices split from Phase 3 §16), the path is a containerized backend (already true — Railway runs containers) redeployed onto a Kubernetes cluster (EKS/GKE) with minimal application changes, since the backend was never written with Railway-specific assumptions baked into application code (no Railway SDK calls, only standard env vars and HTTP/WebSocket). This mirrors Phase 1 §10.4's "the architecture is migration-ready, not migrated" philosophy applied to infrastructure instead of code.

---

## 12. Cost Optimization

- **NeonDB's serverless scale-to-zero** on non-production branches (dev/preview) means idle preview databases cost nothing between PR activity — directly leveraging the branching model (§6) for cost, not just workflow convenience.
- **Vercel's static-hosting + edge-cache model** means frontend hosting cost scales with actual traffic/bandwidth, not pre-provisioned capacity.
- **Railway backend instance count** is the main lever tied to real load — scaling Phase 1 §10.2's stateless instances up only during known high-traffic windows (scheduled tournament dates) rather than over-provisioning year-round is the most direct cost lever available, and is straightforward specifically because the stateless design (§1, Phase 1 §2.6) makes scaling instance count a safe, side-effect-free operation.
- **Redis sizing** kept minimal (§10) since it holds only ephemeral hot-path data, never grown "just in case."

---

*End of Phase 6 Infrastructure, Security & DevOps Document.*
