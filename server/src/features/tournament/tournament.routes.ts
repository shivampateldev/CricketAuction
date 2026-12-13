import { Router } from "express";
import { tournamentController } from "./tournament.controller";
import { authenticate } from "../../middleware/authenticate";
import { validate } from "../../middleware/validate";
import { createTournamentSchema, createMatchSchema } from "../../validation/tournament.schema";

export const tournamentRouter = Router();

// All routes authenticated; write ownership (organizer of the tournament's
// auction) is enforced in the service layer.
tournamentRouter.use(authenticate);

tournamentRouter.post("/", validate(createTournamentSchema), tournamentController.create);
tournamentRouter.get("/by-auction/:auctionId", tournamentController.byAuction);
tournamentRouter.get("/:id", tournamentController.get);
tournamentRouter.get("/:id/standings", tournamentController.standings);
tournamentRouter.post("/:id/matches", validate(createMatchSchema), tournamentController.createMatch);
