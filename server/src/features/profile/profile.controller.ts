import type { PlayerProfileStatus } from "@prisma/client";
import { profileService } from "./profile.service";
import { asyncHandler } from "../../utils/asyncHandler";

const VALID_STATUSES: PlayerProfileStatus[] = ["draft", "claimed", "eligible"];

const parseStatus = (raw: unknown): PlayerProfileStatus | undefined =>
  typeof raw === "string" && (VALID_STATUSES as string[]).includes(raw)
    ? (raw as PlayerProfileStatus)
    : undefined;

export const profileController = {
  list: asyncHandler(async (req, res) => {
    if (req.query.mine === "true") {
      const profile = await profileService.myProfile(req.user!.id);
      res.status(200).json({ profiles: profile ? [profile] : [] });
      return;
    }
    const profiles = await profileService.list({
      status: parseStatus(req.query.status),
      search: typeof req.query.search === "string" ? req.query.search : undefined,
    });
    res.status(200).json({ profiles });
  }),

  get: asyncHandler(async (req, res) => {
    const profile = await profileService.get(req.params.id);
    res.status(200).json({ profile });
  }),

  update: asyncHandler(async (req, res) => {
    const profile = await profileService.update(req.params.id, req.user!.id, req.body);
    res.status(200).json({ profile });
  }),

  setRatings: asyncHandler(async (req, res) => {
    const profile = await profileService.setRatings(req.params.id, req.user!.id, req.body);
    res.status(200).json({ profile });
  }),
};
