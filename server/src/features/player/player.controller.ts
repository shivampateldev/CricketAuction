import { playerService } from "./player.service";
import { asyncHandler } from "../../utils/asyncHandler";

export const playerController = {
  // Roster redesign: generate blank slots, claim a slot to join, organizer roster view.
  generate: asyncHandler(async (req, res) => {
    const players = await playerService.generateSlots(req.params.auctionId, req.user!.id, req.body.count);
    res.status(201).json({ players });
  }),

  joinAsPlayer: asyncHandler(async (req, res) => {
    const result = await playerService.claimSlot(req.body.claimCode, req.user!.id);
    res.status(200).json(result);
  }),

  roster: asyncHandler(async (req, res) => {
    const players = await playerService.roster(req.params.auctionId, req.user!.id);
    res.status(200).json({ players });
  }),

  create: asyncHandler(async (req, res) => {
    const player = await playerService.create(req.params.auctionId, req.user!.id, req.body);
    res.status(201).json({ player });
  }),

  bulkImport: asyncHandler(async (req, res) => {
    const result = await playerService.bulkImport(req.params.auctionId, req.user!.id, req.body.players);
    res.status(200).json(result);
  }),

  list: asyncHandler(async (req, res) => {
    const page = Number(req.query.page ?? 1);
    const pageSize = Number(req.query.pageSize ?? 500);
    const players = await playerService.list(req.params.auctionId, req.query.status as string, page, pageSize);
    res.status(200).json({ players, page, pageSize });
  }),

  update: asyncHandler(async (req, res) => {
    const player = await playerService.update(req.params.playerId, req.user!.id, req.body);
    res.status(200).json({ player });
  }),

  remove: asyncHandler(async (req, res) => {
    await playerService.remove(req.params.playerId, req.user!.id);
    res.status(204).send();
  }),
};
