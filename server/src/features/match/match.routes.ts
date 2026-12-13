import { Router } from "express";
import { matchController } from "./match.controller";
import { authenticate } from "../../middleware/authenticate";
import { validate } from "../../middleware/validate";
import { rateLimit } from "../../middleware/rateLimit";
import { updateMatchSchema, startInningsSchema, scoreActionSchema, completeMatchSchema, assignScorerSchema } from "../../validation/match.schema";

export const matchRouter = Router();

// All routes authenticated; write ownership is enforced in the service.
matchRouter.use(authenticate);

// Static path must precede "/:id" so it isn't swallowed as an id.
matchRouter.get("/assigned", matchController.assigned);

matchRouter.get("/:id", matchController.get);
matchRouter.patch("/:id", validate(updateMatchSchema), matchController.update);
matchRouter.post("/:id/scorer", validate(assignScorerSchema), matchController.assignScorer);
matchRouter.post("/:id/innings", validate(startInningsSchema), matchController.startInnings);

// Scoring is bursty but single-user — a generous limit still blunts abuse.
const scoreRateLimit = rateLimit({ windowSeconds: 60, max: 120, keyPrefix: "match-score" });
matchRouter.post("/:id/score", scoreRateLimit, validate(scoreActionSchema), matchController.score);

matchRouter.post("/:id/complete", validate(completeMatchSchema), matchController.complete);
