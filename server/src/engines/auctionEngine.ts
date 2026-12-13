import { AUCTION_TRANSITIONS, AuctionStatusValue } from "../constants/auctionStatus";
import { ConflictError } from "../utils/errors";

// Auction Engine (Phase 3 §7) — owns lifecycle state-transition legality.
// Pure logic, no I/O, so it's trivially unit-testable.
export const auctionEngine = {
  assertTransition(current: AuctionStatusValue, next: AuctionStatusValue) {
    const allowed = AUCTION_TRANSITIONS[current];
    if (!allowed.includes(next)) {
      throw new ConflictError(`Cannot transition auction from "${current}" to "${next}"`);
    }
  },
};
