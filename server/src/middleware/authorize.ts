import { RequestHandler } from "express";
import { AuthenticationError, AuthorizationError } from "../utils/errors";
import { Role } from "../constants/roles";

// Coarse, route-level role gate (Phase 3 §3/§4). This is UX-layer convenience on
// the frontend but the actual security boundary here on the backend — fine-grained
// per-resource checks (e.g. "is this the leader of THIS team") still happen inside
// the relevant service, since that can't be expressed as a static route role.
export const authorize =
  (...roles: Role[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.user) {
      throw new AuthenticationError();
    }
    if (!roles.includes(req.user.role)) {
      throw new AuthorizationError();
    }
    next();
  };
