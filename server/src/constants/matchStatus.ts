export const TOURNAMENT_STATUS = {
  SETUP: "setup",
  ACTIVE: "active",
  COMPLETED: "completed",
} as const;

export type TournamentStatusValue = (typeof TOURNAMENT_STATUS)[keyof typeof TOURNAMENT_STATUS];

export const MATCH_STATUS = {
  SCHEDULED: "scheduled",
  LIVE: "live",
  COMPLETED: "completed",
  ABANDONED: "abandoned",
} as const;

export type MatchStatusValue = (typeof MATCH_STATUS)[keyof typeof MATCH_STATUS];
