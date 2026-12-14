import { prisma } from "../db/prisma";
import { budgetEngine } from "./budgetEngine";
import { ConflictError, NotFoundError } from "../utils/errors";
import { AUCTION_STATUS, PLAYER_STATUS } from "../constants/auctionStatus";
import { AuctionRules } from "./auctionRules.types";

interface PlaceBidInput {
  auctionId: string;
  playerId: string;
  teamId: string;
  placedById: string;
  amount: number;
}

// Bid Engine (Phase 3 §7) — the single highest-risk operation in the system
// (Phase 1 §3.5, Phase 4 §7). Validates and commits a bid inside one locked
// transaction so concurrent bids on the same player are serialized by Postgres
// itself, not by application-level coordination.
export const bidEngine = {
  async placeBid(input: PlaceBidInput) {
    return prisma.$transaction(
      async (tx) => {
        // Row-level lock — the serialization point. Concurrent bids AND the
        // timer-driven sale finalization (winnerEngine) all take this same
        // player lock, so everything that touches this player is serialized by
        // Postgres itself.
        await tx.$queryRaw`SELECT id FROM players WHERE id = ${input.playerId} FOR UPDATE`;

        const player = await tx.player.findUniqueOrThrow({ where: { id: input.playerId } });
        const auction = await tx.auction.findUniqueOrThrow({ where: { id: input.auctionId } });

        if (auction.status !== AUCTION_STATUS.LIVE) {
          throw new ConflictError("Auction is not currently live");
        }
        if (player.status !== PLAYER_STATUS.ON_BLOCK) {
          throw new ConflictError("This player is not currently up for bidding");
        }
        if (player.currentBidTeamId && player.currentBidTeamId === input.teamId) {
          throw new ConflictError("Your team currently holds the highest bid");
        }

        const rules = (auction.rules as AuctionRules) ?? {};
        const increment = rules.bidIncrement ?? 100;
        const floor = player.currentBidAmount ? Number(player.currentBidAmount) : Number(player.basePrice) - increment;

        if (input.amount < floor + increment) {
          throw new ConflictError(`Bid must be at least ${floor + increment}`);
        }

        // No FOR UPDATE on the team: remainingPurse is only written at sale
        // finalization (winnerEngine.deduct), which takes the player lock above,
        // and only one player is ever on the block — so a single team can never
        // have two concurrent bids racing this read. Skipping the lock saves a
        // network round-trip per bid.
        const team = await tx.team.findUniqueOrThrow({ where: { id: input.teamId } });
        if (team.auctionId !== input.auctionId) {
          throw new NotFoundError("Team does not belong to this auction");
        }

        // Squad size only affects the budget check when the minimum-squad
        // reserve rule is enabled — skip the count query entirely otherwise.
        const squadSize =
          rules.reserveMinimumSquadPurse && rules.minSquadSize
            ? await tx.player.count({ where: { soldToTeamId: input.teamId } })
            : 0;
        budgetEngine.assertCanAfford(team, input.amount, rules, squadSize);

        const bid = await tx.bid.create({
          data: {
            auctionId: input.auctionId,
            playerId: input.playerId,
            teamId: input.teamId,
            placedById: input.placedById,
            amount: input.amount,
          },
        });

        const updatedPlayer = await tx.player.update({
          where: { id: input.playerId },
          data: { currentBidAmount: input.amount, currentBidTeamId: input.teamId },
        });

        return { bid, player: updatedPlayer, team };
      },
      // Raised from Prisma's 5s default so a lock-contention wait (a burst of
      // bids on the same player) can't trip the timeout and close the
      // transaction mid-flight — the "Transaction not found" error.
      { maxWait: 10_000, timeout: 20_000 },
    );
  },
};
