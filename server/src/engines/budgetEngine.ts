import { Prisma } from "@prisma/client";
import { ConflictError } from "../utils/errors";
import { AuctionRules } from "./auctionRules.types";

interface TeamLike {
  remainingPurse: Prisma.Decimal | number;
}

// Budget Engine (Phase 3 §7) — owns all purse arithmetic. The Bid Engine asks
// "can this team afford this bid"; it never computes purse math itself.
export const budgetEngine = {
  assertCanAfford(
    team: TeamLike,
    bidAmount: number,
    rules: AuctionRules,
    currentSquadSize: number,
  ) {
    const remaining = Number(team.remainingPurse);
    let reserve = 0;

    // Reserve enough purse to still fill the minimum required squad size after this bid
    // (a common cricket-auction rule, Phase 1 §3.5) — every remaining-required slot beyond
    // this one is assumed to cost at least 0 (a floor, not a real minimum bid amount).
    if (rules.reserveMinimumSquadPurse && rules.minSquadSize) {
      const slotsAfterThisBid = Math.max(rules.minSquadSize - (currentSquadSize + 1), 0);
      reserve = slotsAfterThisBid; // minimal placeholder reserve; refined per-tournament base prices in future work
    }

    if (remaining - bidAmount < reserve) {
      throw new ConflictError("Insufficient remaining purse for this bid");
    }
  },

  // Must be called inside the same transaction as the winning bid insert (Phase 4 §7) —
  // never independently, since remainingPurse is a denormalized cache of bid history.
  deduct(tx: Prisma.TransactionClient, teamId: string, amount: number) {
    return tx.team.update({
      where: { id: teamId },
      data: { remainingPurse: { decrement: amount } },
    });
  },
};
