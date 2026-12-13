import { Router } from "express";
import { profileController } from "./profile.controller";
import { authenticate } from "../../middleware/authenticate";
import { validate } from "../../middleware/validate";
import { updateProfileSchema, ratingsSchema } from "../../validation/profile.schema";

export const profileRouter = Router();

// Profiles are player-owned (roster redesign). A profile is created when a user
// first claims a roster slot (see POST /auctions/join-as-player); these routes
// only read/edit it. Edits are owner-only, enforced in the service.
profileRouter.use(authenticate);

profileRouter.get("/", profileController.list);
profileRouter.get("/:id", profileController.get);
profileRouter.patch("/:id", validate(updateProfileSchema), profileController.update);
profileRouter.patch("/:id/ratings", validate(ratingsSchema), profileController.setRatings);
