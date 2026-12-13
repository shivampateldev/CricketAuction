import { tournamentService } from "./tournament.service";
import { asyncHandler } from "../../utils/asyncHandler";

export const tournamentController = {
  create: asyncHandler(async (req, res) => {
    const tournament = await tournamentService.create(req.body.auctionId, req.user!.id, req.body.name);
    res.status(201).json({ tournament });
  }),

  get: asyncHandler(async (req, res) => {
    const tournament = await tournamentService.get(req.params.id);
    res.status(200).json({ tournament });
  }),

  byAuction: asyncHandler(async (req, res) => {
    const tournament = await tournamentService.getByAuction(req.params.auctionId);
    res.status(200).json({ tournament });
  }),

  standings: asyncHandler(async (req, res) => {
    const standings = await tournamentService.standings(req.params.id);
    res.status(200).json(standings);
  }),

  createMatch: asyncHandler(async (req, res) => {
    const match = await tournamentService.createMatch(req.params.id, req.user!.id, req.body);
    res.status(201).json({ match });
  }),
};
