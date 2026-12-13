import type { PlayerProfileStatus } from "@prisma/client";
import { profileRepository } from "./profile.repository";
import { NotFoundError, AuthorizationError } from "../../utils/errors";
import { UpdateProfileInput, RatingsInput } from "../../validation/profile.schema";

const computeOverall = (ratings: RatingsInput): number => {
  const total =
    ratings.battingSkill +
    ratings.bowlingSkill +
    ratings.fieldingSkill +
    ratings.keepingSkill +
    ratings.fitnessSkill +
    ratings.captaincySkill;
  return Math.round((total / 6) * 10) / 10;
};

type ProfileLike = {
  displayName?: string | null;
  battingSkill?: number | null;
  bowlingSkill?: number | null;
  fieldingSkill?: number | null;
  keepingSkill?: number | null;
  fitnessSkill?: number | null;
  captaincySkill?: number | null;
};

// A profile is auction-ready once it has a display name and all six skills.
export const isProfileReady = (p?: ProfileLike | null): boolean =>
  !!(
    p &&
    p.displayName &&
    p.battingSkill != null &&
    p.bowlingSkill != null &&
    p.fieldingSkill != null &&
    p.keepingSkill != null &&
    p.fitnessSkill != null &&
    p.captaincySkill != null
  );

const statusFor = (p: ProfileLike): PlayerProfileStatus => (isProfileReady(p) ? "eligible" : "claimed");

export const profileService = {
  // Returns the user's single global profile, creating an empty one on first use
  // (called when they first claim a roster slot). One profile per user.
  async getOrCreateForUser(userId: string) {
    const existing = await profileRepository.findByUserId(userId);
    if (existing) return existing;
    return profileRepository.create({ userId, createdById: userId });
  },

  list: (filters: { status?: PlayerProfileStatus; search?: string }) => profileRepository.list(filters),

  myProfile: (userId: string) => profileRepository.findByUserId(userId),

  async get(profileId: string) {
    const profile = await profileRepository.findById(profileId);
    if (!profile) throw new NotFoundError("Profile not found");
    return profile;
  },

  async update(profileId: string, userId: string, input: UpdateProfileInput) {
    const profile = await profileRepository.findById(profileId);
    if (!profile) throw new NotFoundError("Profile not found");
    if (profile.userId !== userId) throw new AuthorizationError("You can only edit your own profile");
    const merged = { ...profile, ...input };
    return profileRepository.update(profileId, { ...input, status: statusFor(merged) });
  },

  async setRatings(profileId: string, userId: string, ratings: RatingsInput) {
    const profile = await profileRepository.findById(profileId);
    if (!profile) throw new NotFoundError("Profile not found");
    if (profile.userId !== userId) throw new AuthorizationError("You can only rate your own profile");
    const merged = { ...profile, ...ratings };
    return profileRepository.update(profileId, {
      ...ratings,
      overallRating: computeOverall(ratings),
      status: statusFor(merged),
    });
  },
};
