import { matchService } from "./match.service";
import { asyncHandler } from "../../utils/asyncHandler";

export const matchController = {
  get: asyncHandler(async (req, res) => {
    const match = await matchService.snapshot(req.params.id);
    res.status(200).json({ match });
  }),

  assigned: asyncHandler(async (req, res) => {
    const matches = await matchService.listAssigned(req.user!.id);
    res.status(200).json({ matches });
  }),

  assignScorer: asyncHandler(async (req, res) => {
    const match = await matchService.assignScorer(req.params.id, req.user!.id, req.body.email);
    res.status(200).json({ match });
  }),

  update: asyncHandler(async (req, res) => {
    const match = await matchService.update(req.params.id, req.user!.id, req.body);
    res.status(200).json({ match });
  }),

  startInnings: asyncHandler(async (req, res) => {
    const innings = await matchService.startInnings(
      req.params.id,
      req.user!.id,
      req.body.inningsNo,
      req.body.battingTeamId,
    );
    res.status(201).json({ innings });
  }),

  score: asyncHandler(async (req, res) => {
    const innings = await matchService.applyScore(req.params.id, req.user!.id, req.body);
    res.status(200).json({ innings });
  }),

  complete: asyncHandler(async (req, res) => {
    const match = await matchService.complete(req.params.id, req.user!.id, req.body);
    res.status(200).json({ match });
  }),
};
