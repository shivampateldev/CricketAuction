import { z } from "zod";

// A player joins an auction by entering their slot's code (roster redesign).
export const joinAuctionSchema = z.object({
  claimCode: z.string().min(1, "Enter your player code"),
});
