import { z } from "zod";

// One submission creates the auction + teams + a set of blank player slots
// (roster redesign). Players then join those slots with codes and build their
// own profiles; the organizer prices + publishes later.
export const createFullAuctionSchema = z.object({
  name: z.string().min(1, "Auction name is required").max(160),
  timerSeconds: z.coerce.number().int().min(10, "Minimum 10 seconds").max(120, "Maximum 120 seconds").default(30),
  pauseAfterSold: z.boolean().default(false),
  // The three quick-bid increment buttons shown to team leaders on the live
  // stage. Admin sets them here; each becomes a "+X" button that raises the
  // current bid by that amount.
  quickBids: z
    .array(z.coerce.number().int().positive("Must be greater than 0"))
    .length(3, "Set all three quick-bid amounts")
    .default([50, 100, 150]),
  teams: z
    .array(
      z.object({
        name: z.string().min(1, "Team name is required").max(120),
        leaderName: z.string().min(1, "Leader name is required").max(120),
        leaderPhotoUrl: z.string().optional(),
        startingPurse: z.coerce.number().positive("Starting purse must be greater than 0"),
      }),
    )
    .min(2, "Add at least 2 teams"),
  // How many player slots (codes) to generate. Players claim these to join.
  playerCount: z.coerce.number().int().min(1, "At least 1 player").max(500, "Maximum 500").default(8),
});

export const joinAsLeaderSchema = z.object({
  teamJoinCode: z.string().min(1, "Enter your team's join code"),
});

export const joinAsViewerSchema = z.object({
  viewerJoinCode: z.string().min(1, "Enter the viewer join code"),
});
