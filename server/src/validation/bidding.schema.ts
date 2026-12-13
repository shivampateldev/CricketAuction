import { z } from "zod";

export const placeBidSchema = z.object({
  playerId: z.string().uuid(),
  amount: z.number().positive(),
});

export const overrideSoldSchema = z.object({
  teamId: z.string().uuid(),
  price: z.number().positive(),
  reason: z.string().min(1, "A reason is required for manual overrides"),
});

export const markUnsoldSchema = z.object({
  reason: z.string().min(1, "A reason is required for manual overrides"),
});

export type PlaceBidInput = z.infer<typeof placeBidSchema>;
