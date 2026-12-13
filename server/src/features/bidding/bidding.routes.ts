import { Router } from "express";
import { biddingController } from "./bidding.controller";
import { authenticate } from "../../middleware/authenticate";
import { authorize } from "../../middleware/authorize";
import { validate } from "../../middleware/validate";
import { rateLimit } from "../../middleware/rateLimit";
import { ROLES } from "../../constants/roles";
import { placeBidSchema, overrideSoldSchema, markUnsoldSchema } from "../../validation/bidding.schema";

export const biddingRouter = Router();

biddingRouter.use(authenticate);

biddingRouter.post("/auctions/:auctionId/next-player", authorize(ROLES.ADMIN), biddingController.nextPlayer);
biddingRouter.get("/auctions/:auctionId/bids", biddingController.history);

const bidRateLimit = rateLimit({ windowSeconds: 10, max: 15, keyPrefix: "bid" });
biddingRouter.post(
  "/auctions/:auctionId/bids",
  authorize(ROLES.TEAM_LEADER),
  bidRateLimit,
  validate(placeBidSchema),
  biddingController.placeBid,
);

biddingRouter.post(
  "/auctions/:auctionId/players/:playerId/override-sold",
  authorize(ROLES.ADMIN),
  validate(overrideSoldSchema),
  biddingController.overrideSold,
);
biddingRouter.post(
  "/auctions/:auctionId/players/:playerId/mark-unsold",
  authorize(ROLES.ADMIN),
  validate(markUnsoldSchema),
  biddingController.markUnsold,
);
