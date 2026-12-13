import { prisma } from "../db/prisma";
import { budgetEngine } from "./budgetEngine";
import { PLAYER_STATUS } from "../constants/auctionStatus";

// Winner Engine (Phase 3 §7) — triggered by timer expiry (Phase 1 §3.6), not by
// a bid event, which is why it's a separate engine from the Bid Engine.
export const winnerEngine = {
  async finalizeSale(playerId: string) {
    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM players WHERE id = ${playerId} FOR UPDATE`;
      const player = await tx.player.findUniqueOrThrow({ where: { id: playerId } });

      if (player.currentBidTeamId && player.currentBidAmount) {
        await budgetEngine.deduct(tx, player.currentBidTeamId, Number(player.currentBidAmount));

        const sold = await tx.player.update({
          where: { id: playerId },
          data: {
            status: PLAYER_STATUS.SOLD,
            soldToTeamId: player.currentBidTeamId,
            soldPrice: player.currentBidAmount,
          },
        });
        return { outcome: "sold" as const, player: sold };
      }

      const unsold = await tx.player.update({
        where: { id: playerId },
        data: { status: PLAYER_STATUS.UNSOLD },
      });
      return { outcome: "unsold" as const, player: unsold };
    });
  },
};
