export const ROLES = {
  ADMIN: "admin",
  TEAM_LEADER: "team_leader",
  VIEWER: "viewer",
  PLAYER: "player",
  SCORER: "scorer",
} as const;

export type Role = (typeof ROLES)[keyof typeof ROLES];
