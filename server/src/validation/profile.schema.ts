import { z } from "zod";
import { photoUrlSchema } from "./photo.schema";

// A single cricket skill rating: integer 0–10.
const skill = z.number().int().min(0).max(10);

export const updateProfileSchema = z.object({
  displayName: z.string().min(1).max(120).optional(),
  photoUrl: photoUrlSchema,
  bio: z.string().max(500).optional(),
});

// All six required — a player self-rates to become auction-ready.
export const ratingsSchema = z.object({
  battingSkill: skill,
  bowlingSkill: skill,
  fieldingSkill: skill,
  keepingSkill: skill,
  fitnessSkill: skill,
  captaincySkill: skill,
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type RatingsInput = z.infer<typeof ratingsSchema>;
