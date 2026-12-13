import { RequestHandler } from "express";
import { ZodSchema } from "zod";

type Target = "body" | "params" | "query";

// Parses+replaces req[target] with the validated, typed result (Phase 3 §2/§3).
// Throws (ZodError, caught by errorHandler) rather than returning a response itself,
// so controllers can trust the shape is already correct by the time they run.
export const validate =
  (schema: ZodSchema, target: Target = "body"): RequestHandler =>
  (req, _res, next) => {
    req[target] = schema.parse(req[target]);
    next();
  };
