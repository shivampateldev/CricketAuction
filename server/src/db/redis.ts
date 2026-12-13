import Redis from "ioredis";
import { env } from "../config/env";
import { logger } from "../logger/logger";

// Single Redis connection: backs hot auction-state cache (Phase 1 §2.8),
// Socket.IO's adapter (sockets/io.ts), and rate limiting (middleware/rateLimit.ts).
export const redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: null });

// Without this, an unhandled 'error' event on any EventEmitter (including
// ioredis's client) crashes the whole process — a transient network blip
// must degrade the cache/rate-limit path, not take down the API.
redis.on("error", (err) => {
  logger.error({ err }, "Redis connection error");
});
