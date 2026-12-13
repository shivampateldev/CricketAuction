import { Router } from "express";
import { authController } from "./auth.controller";
import { authenticate } from "../../middleware/authenticate";
import { rateLimit } from "../../middleware/rateLimit";

export const authRouter = Router();

const authRateLimit = rateLimit({ windowSeconds: 60, max: 30, keyPrefix: "auth-me" });

authRouter.get("/me", authRateLimit, authenticate, authController.me);
