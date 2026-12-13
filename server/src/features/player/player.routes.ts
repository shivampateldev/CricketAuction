import { Router } from "express";
import { playerController } from "./player.controller";
import { authenticate } from "../../middleware/authenticate";
import { authorize } from "../../middleware/authorize";
import { validate } from "../../middleware/validate";
import { ROLES } from "../../constants/roles";
import { updatePlayerSchema } from "../../validation/player.schema";

export const playerRouter = Router();

playerRouter.use(authenticate);

playerRouter.patch("/:playerId", authorize(ROLES.ADMIN), validate(updatePlayerSchema), playerController.update);
playerRouter.delete("/:playerId", authorize(ROLES.ADMIN), playerController.remove);
