import { z } from "zod";
import { photoUrlSchema } from "./photo.schema";

// Legacy manual add (name-based). The main roster flow uses generateSlots + join.
export const createPlayerSchema = z.object({
  name: z.string().min(1).max(160),
  basePrice: z.number().nonnegative(),
  photoUrl: photoUrlSchema,
  metadata: z.record(z.unknown()).optional(),
});

// Editing a slot — the organizer mainly sets/updates basePrice here.
export const updatePlayerSchema = z.object({
  name: z.string().min(1).max(160).optional(),
  basePrice: z.number().nonnegative().optional(),
  photoUrl: photoUrlSchema,
  metadata: z.record(z.unknown()).optional(),
});

export const bulkImportPlayersSchema = z.object({
  players: z.array(createPlayerSchema).min(1).max(500),
});

// Roster redesign: generate N blank slots (each gets a claim code).
export const generateSlotsSchema = z.object({
  count: z.number().int().min(1).max(500),
});

// A player joins an auction by entering their slot's claim code.
export const joinAsPlayerSchema = z.object({
  claimCode: z.string().min(1, "Enter your player code"),
});

export type CreatePlayerInput = z.infer<typeof createPlayerSchema>;
