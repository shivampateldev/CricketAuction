import { teamService } from "./team.service";
import { asyncHandler } from "../../utils/asyncHandler";

export const teamController = {
  create: asyncHandler(async (req, res) => {
    const team = await teamService.create(req.params.auctionId, req.user!.id, req.body);
    res.status(201).json({ team });
  }),

  list: asyncHandler(async (req, res) => {
    const teams = await teamService.list(req.params.auctionId);
    res.status(200).json({ teams });
  }),

  update: asyncHandler(async (req, res) => {
    const team = await teamService.update(req.params.teamId, req.user!.id, req.body);
    res.status(200).json({ team });
  }),

  remove: asyncHandler(async (req, res) => {
    await teamService.remove(req.params.teamId, req.user!.id);
    res.status(204).send();
  }),
};
