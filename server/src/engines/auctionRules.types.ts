// Shared shape of Auction.rules (jsonb) used across engines.
export interface AuctionRules {
  bidIncrement?: number;
  // The three admin-configured quick-bid increments shown as buttons on the
  // live stage (e.g. [50, 100, 150]). bidIncrement is kept in sync with the
  // smallest of these so every button always clears the minimum-raise check.
  quickBids?: number[];
  timerSeconds?: number;
  pauseAfterSold?: boolean;
  reserveMinimumSquadPurse?: boolean;
  minSquadSize?: number;
  playerOrder?: "sequential" | "random";
}
