import { RequestHandler } from "express";
import { redis } from "../db/redis";
import { RateLimitError } from "../utils/errors";

interface RateLimitOptions {
  windowSeconds: number;
  max: number;
  keyPrefix: string;
}

// Redis-backed fixed-window limiter (Phase 3 §11) — holds across multiple
// server instances, unlike an in-memory counter, which is mandatory once
// the backend is horizontally scaled (Phase 1 §10.2).
export const rateLimit = (options: RateLimitOptions): RequestHandler => {
  return async (req, _res, next) => {
    const identity = req.user?.id ?? req.ip;
    const key = `ratelimit:${options.keyPrefix}:${identity}`;

    const count = await redis.incr(key);
    if (count === 1) {
      await redis.expire(key, options.windowSeconds);
    }

    if (count > options.max) {
      throw new RateLimitError();
    }

    next();
  };
};
