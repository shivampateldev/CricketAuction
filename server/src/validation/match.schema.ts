import { z } from "zod";

export const updateMatchSchema = z.object({
  status: z.enum(["scheduled", "live", "completed", "abandoned"]).optional(),
  tossWinnerTeamId: z.string().uuid().optional(),
  battingFirstTeamId: z.string().uuid().optional(),
  scorerId: z.string().uuid().optional(),
});

export const startInningsSchema = z.object({
  inningsNo: z.number().int().min(1).max(2),
  battingTeamId: z.string().uuid(),
});

// One scoring action per call — applied by scoreEngine, broadcast to the room.
export const scoreActionSchema = z.object({
  action: z.enum(["run", "wicket", "extra", "undo", "setBatsmen", "setBowler"]),
  runs: z.number().int().min(0).max(6).optional(),
  kind: z.enum(["wide", "noball", "bye", "legbye"]).optional(),
  striker: z.string().max(60).optional(),
  nonStriker: z.string().max(60).optional(),
  bowler: z.string().max(60).optional(),
});

export const completeMatchSchema = z.object({
  winnerTeamId: z.string().uuid().optional(),
  resultText: z.string().max(200).optional(),
});

export const assignScorerSchema = z.object({
  email: z.string().email("A valid email is required"),
});
