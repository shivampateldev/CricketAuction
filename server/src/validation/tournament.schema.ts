import { z } from "zod";

export const createTournamentSchema = z.object({
  auctionId: z.string().uuid(),
  name: z.string().min(1, "Tournament name is required").max(160),
});

export const createMatchSchema = z.object({
  teamAId: z.string().uuid(),
  teamBId: z.string().uuid(),
  scheduledAt: z.string().datetime().optional(),
});

export type CreateMatchInput = z.infer<typeof createMatchSchema>;
