import { biddingService } from "./bidding.service";
import { asyncHandler } from "../../utils/asyncHandler";

export const biddingController = {
  nextPlayer: asyncHandler(async (req, res) => {
    const { playerId } = req.body;
    const result = await biddingService.advanceToNextPlayer(req.params.auctionId, req.user!.id, playerId);
    res.status(200).json(result);
  }),

  history: asyncHandler(async (req, res) => {
    const cursor = req.query.cursor as string | undefined;
    const limit = Number(req.query.limit ?? 50);
    const bids = await biddingService.history(req.params.auctionId, cursor, limit);
    res.status(200).json({ bids });
  }),

  // REST fallback for placing a bid — Socket.IO (bid:place) is the primary path
  // (Phase 1 §3.5); this exists for clients/contexts without a live socket.
  placeBid: asyncHandler(async (req, res) => {
    const result = await biddingService.placeBid(
      req.params.auctionId,
      req.body.playerId,
      req.user!.id,
      req.body.amount,
    );
    res.status(200).json(result);
  }),

  overrideSold: asyncHandler(async (req, res) => {
    const { teamId, price, reason } = req.body;
    const player = await biddingService.overrideSold(
      req.params.auctionId,
      req.params.playerId,
      req.user!.id,
      teamId,
      price,
      reason,
    );
    res.status(200).json({ player });
  }),

  markUnsold: asyncHandler(async (req, res) => {
    const player = await biddingService.markUnsold(
      req.params.auctionId,
      req.params.playerId,
      req.user!.id,
      req.body.reason,
    );
    res.status(200).json({ player });
  }),
};
