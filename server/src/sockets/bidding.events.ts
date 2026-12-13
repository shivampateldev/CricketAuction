import { Socket } from "socket.io";
import { auctionRoom } from "./io";
import { auctionService } from "../features/auction/auction.service";
import { biddingService } from "../features/bidding/bidding.service";
import { logger } from "../logger/logger";

type Ack = (response: { ok: true; data?: unknown } | { ok: false; error: string }) => void;

// Event flow per Phase 3 §8. Each handler maps 1:1 to the documented event table.
export const registerBiddingEvents = (socket: Socket) => {
  socket.on("auction:join", async ({ auctionId }: { auctionId: string }, ack: Ack) => {
    try {
      const auction = await auctionService.snapshot(auctionId, socket.data.user!.id);
      const liveState = await auctionService.liveState(auctionId);
      socket.join(auctionRoom(auctionId));
      ack({ ok: true, data: { auction, liveState } });
    } catch (err) {
      ack({ ok: false, error: (err as Error).message });
    }
  });

  socket.on(
    "bid:place",
    async ({ auctionId, playerId, amount }: { auctionId: string; playerId: string; amount: number }, ack: Ack) => {
      try {
        await biddingService.placeBid(auctionId, playerId, socket.data.user!.id, amount);
        ack({ ok: true });
      } catch (err) {
        // Rejection is sent privately to the originating client only (Phase 1 §3.5 step 5) —
        // the room-wide "bid:accepted" broadcast already happened inside biddingService for the winner.
        ack({ ok: false, error: (err as Error).message });
      }
    },
  );

  socket.on(
    "rtm:decision",
    async (
      { auctionId, playerId, decision }: { auctionId: string; playerId: string; decision: "exercise" | "decline" },
      ack: Ack,
    ) => {
      try {
        if (decision === "exercise") {
          await biddingService.exerciseRtm(auctionId, playerId, socket.data.user!.id);
        } else {
          await biddingService.declineRtm(auctionId, playerId, socket.data.user!.id);
        }
        ack({ ok: true });
      } catch (err) {
        ack({ ok: false, error: (err as Error).message });
      }
    },
  );

  socket.on("disconnect", () => {
    logger.debug({ socketId: socket.id }, "Socket disconnected");
  });
};
