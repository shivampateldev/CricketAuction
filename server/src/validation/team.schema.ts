import { z } from "zod";
import { photoUrlSchema } from "./photo.schema";

export const createTeamSchema = z.object({
  name: z.string().min(1).max(120),
  leaderName: z.string().min(1, "Leader name is required").max(120),
  leaderPhotoUrl: photoUrlSchema,
  startingPurse: z.number().positive(),
});

export const updateTeamSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  leaderName: z.string().min(1).max(120).optional(),
  leaderPhotoUrl: photoUrlSchema,
});

export type CreateTeamInput = z.infer<typeof createTeamSchema>;
