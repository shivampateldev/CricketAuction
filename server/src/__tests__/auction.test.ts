import { describe, it, expect, beforeAll } from "vitest";

beforeAll(() => {
  process.env.DATABASE_URL = "postgresql://user:pass@localhost:5432/test";
  process.env.REDIS_URL = "redis://localhost:6379";
  process.env.FIREBASE_PROJECT_ID = "test-project";
  process.env.FIREBASE_CLIENT_EMAIL = "test@test-project.iam.gserviceaccount.com";
  process.env.FIREBASE_PRIVATE_KEY = "-----BEGIN PRIVATE KEY-----\ntest\n-----END PRIVATE KEY-----\n";
  process.env.ADMIN_EMAIL = "admin@ctms.test";
});

describe("Single Administrator Allowlist", () => {
  it("allows only the configured ADMIN_EMAIL (case-insensitive)", async () => {
    const { isAuthorizedAdminEmail } = await import("../utils/resolveFirebaseUser");
    expect(isAuthorizedAdminEmail("admin@ctms.test")).toBe(true);
    expect(isAuthorizedAdminEmail("ADMIN@CTMS.TEST")).toBe(true);
    expect(isAuthorizedAdminEmail("attacker@ctms.test")).toBe(false);
    expect(isAuthorizedAdminEmail(null)).toBe(false);
  });
});

describe("Auction Engine State Transitions", () => {
  it("permits valid lifecycle transitions and rejects invalid ones", async () => {
    const { auctionEngine } = await import("../engines/auctionEngine");
    expect(() => auctionEngine.assertTransition("draft", "ready")).not.toThrow();
    expect(() => auctionEngine.assertTransition("ready", "live")).not.toThrow();
    expect(() => auctionEngine.assertTransition("live", "paused")).not.toThrow();
    expect(() => auctionEngine.assertTransition("paused", "live")).not.toThrow();
    expect(() => auctionEngine.assertTransition("draft", "live")).toThrow();
    expect(() => auctionEngine.assertTransition("completed", "live")).toThrow();
  });
});
