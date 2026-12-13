import { RequestHandler } from "express";
import { AuthenticationError } from "../utils/errors";
import { firebaseAuth } from "../config/firebase";
import { resolveFirebaseUser } from "../utils/resolveFirebaseUser";
import { Role } from "../constants/roles";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: { id: string; role: Role };
    }
  }
}

export const authenticate: RequestHandler = async (req, _res, next) => {
  const header = req.headers.authorization;
  const token = header?.startsWith("Bearer ") ? header.slice("Bearer ".length) : null;

  if (!token) {
    next(new AuthenticationError("Missing access token"));
    return;
  }

  try {
    const decoded = await firebaseAuth.verifyIdToken(token);
    const user = await resolveFirebaseUser(decoded);
    req.user = { id: user.id, role: user.role as Role };
    next();
  } catch (err) {
    if (err instanceof AuthenticationError) {
      next(err);
      return;
    }
    next(new AuthenticationError("Invalid or expired access token"));
  }
};
