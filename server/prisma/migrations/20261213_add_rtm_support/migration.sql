-- Add rtm_pending to PlayerStatus enum
ALTER TYPE "PlayerStatus" ADD VALUE IF NOT EXISTS 'rtm_pending';

-- Add RTM and franchise tracking columns to teams
ALTER TABLE "teams"
  ADD COLUMN IF NOT EXISTS "rtm_cards_total" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "rtm_cards_remaining" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "franchise_key" TEXT;

-- Add RTM and previous-season tracking columns to players
ALTER TABLE "players"
  ADD COLUMN IF NOT EXISTS "previous_team_id" TEXT,
  ADD COLUMN IF NOT EXISTS "previous_team_key" TEXT,
  ADD COLUMN IF NOT EXISTS "rtm_eligible" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "rtm_status" TEXT,
  ADD COLUMN IF NOT EXISTS "rtm_team_id" TEXT,
  ADD COLUMN IF NOT EXISTS "rtm_expires_at" TIMESTAMP(3);
