import { getIO, auctionRoom, matchRoom } from "../sockets/io";
import { logger } from "../logger/logger";

// Translation layer between domain events and Socket.IO broadcasts (Phase 1 §7,
// Phase 3 §7). The other engines/services call this; none of them import
// Socket.IO directly, which keeps them transport-agnostic and unit-testable
// without a running socket server.
export const realtimeEngine = {
  broadcast(auctionId: string, event: string, payload: unknown) {
    try {
      getIO().to(auctionRoom(auctionId)).emit(event, payload);
    } catch (err) {
      // Socket server may not be initialized yet in a unit-test context — log, don't throw,
      // since a broadcast failure must never roll back the underlying DB transaction.
      logger.warn({ err, auctionId, event }, "Realtime broadcast skipped");
    }
  },

  // Match-centre broadcasts (2.0 Phase C1) go to the match room instead of an
  // auction room — same transport-agnostic seam, different room namespace.
  broadcastMatch(matchId: string, event: string, payload: unknown) {
    try {
      getIO().to(matchRoom(matchId)).emit(event, payload);
    } catch (err) {
      logger.warn({ err, matchId, event }, "Match broadcast skipped");
    }
  },

  emitToSocket(socketId: string, event: string, payload: unknown) {
    try {
      getIO().to(socketId).emit(event, payload);
    } catch (err) {
      logger.warn({ err, socketId, event }, "Direct emit skipped");
    }
  },
};
