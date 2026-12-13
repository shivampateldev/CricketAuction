import { z } from "zod";

export const auctionRulesSchema = z
  .object({
    bidIncrement: z.number().positive().default(100),
    // Admin-configured quick-bid increments (the +X buttons on the live stage).
    quickBids: z.array(z.number().int().positive()).min(1).max(3).optional(),
    timerSeconds: z.number().int().positive().default(30),
    pauseAfterSold: z.boolean().default(false),
    reserveMinimumSquadPurse: z.boolean().default(false),
    minSquadSize: z.number().int().positive().optional(),
    playerOrder: z.enum(["sequential", "random"]).default("sequential"),
  })
  .partial();

export const createAuctionSchema = z.object({
  name: z.string().min(1).max(160),
  sportType: z.string().min(1).max(60).default("cricket"),
  rules: auctionRulesSchema.optional(),
});

export const updateAuctionSchema = createAuctionSchema.partial();

export const joinAsLeaderSchema = z.object({
  teamJoinCode: z.string().min(1, "Join code is required"),
});

export const joinAsViewerSchema = z.object({
  viewerJoinCode: z.string().min(1, "Join code is required"),
});

export type CreateAuctionInput = z.infer<typeof createAuctionSchema>;
export type UpdateAuctionInput = z.infer<typeof updateAuctionSchema>;
