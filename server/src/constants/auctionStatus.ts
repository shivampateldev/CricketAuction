export const AUCTION_STATUS = {
  DRAFT: "draft",
  READY: "ready",
  LIVE: "live",
  PAUSED: "paused",
  COMPLETED: "completed",
} as const;

export type AuctionStatusValue = (typeof AUCTION_STATUS)[keyof typeof AUCTION_STATUS];

// Legal state transitions — enforced by the Auction Engine (Phase 3 §7).
export const AUCTION_TRANSITIONS: Record<AuctionStatusValue, AuctionStatusValue[]> = {
  [AUCTION_STATUS.DRAFT]: [AUCTION_STATUS.READY],
  [AUCTION_STATUS.READY]: [AUCTION_STATUS.LIVE],
  [AUCTION_STATUS.LIVE]: [AUCTION_STATUS.PAUSED, AUCTION_STATUS.COMPLETED],
  [AUCTION_STATUS.PAUSED]: [AUCTION_STATUS.LIVE, AUCTION_STATUS.COMPLETED],
  [AUCTION_STATUS.COMPLETED]: [],
};

export const PLAYER_STATUS = {
  PENDING: "pending",
  ON_BLOCK: "on_block",
  RTM_PENDING: "rtm_pending",
  SOLD: "sold",
  UNSOLD: "unsold",
} as const;

export type PlayerStatusValue = (typeof PLAYER_STATUS)[keyof typeof PLAYER_STATUS];
