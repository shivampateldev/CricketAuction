import { Router } from "express";
import { teamController } from "./team.controller";
import { authenticate } from "../../middleware/authenticate";
import { authorize } from "../../middleware/authorize";
import { validate } from "../../middleware/validate";
import { ROLES } from "../../constants/roles";
import { updateTeamSchema } from "../../validation/team.schema";

export const teamRouter = Router();

teamRouter.use(authenticate);

teamRouter.patch("/:teamId", authorize(ROLES.ADMIN), validate(updateTeamSchema), teamController.update);
teamRouter.delete("/:teamId", authorize(ROLES.ADMIN), teamController.remove);
