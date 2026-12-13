import { prisma } from "../../db/prisma";
import { PLAYER_STATUS, PlayerStatusValue } from "../../constants/auctionStatus";

// Skill fields surfaced with each player for card rendering — deliberately omits
// claimCode/userId so a profile can't be claimed or de-anonymized via an auction.
const profileSkills = {
  select: {
    id: true,
    displayName: true,
    photoUrl: true,
    battingSkill: true,
    bowlingSkill: true,
    fieldingSkill: true,
    keepingSkill: true,
    fitnessSkill: true,
    captaincySkill: true,
    overallRating: true,
  },
} as const;

export const playerRepository = {
  // The single player currently on the block, if any — used to hydrate a
  // client that connects (or reconnects) mid-auction, after the
  // "auction:player-on-block" broadcast for it already went out.
  findOnBlock: (auctionId: string) =>
    prisma.player.findFirst({
      where: { auctionId, status: PLAYER_STATUS.ON_BLOCK, deletedAt: null },
      include: { currentBidTeam: true, profile: profileSkills },
    }),

  create: (data: {
    auctionId: string;
    name: string;
    basePrice: number;
    photoUrl?: string;
    profileId?: string;
    metadata?: object;
  }) => prisma.player.create({ data }),

  // A blank roster slot with a claim code (roster redesign) — no name/basePrice
  // until a player claims it and the organizer prices it.
  createSlot: (auctionId: string, claimCode: string) =>
    prisma.player.create({ data: { auctionId, claimCode } }),

  createSlots: (auctionId: string, claimCodes: string[]) =>
    prisma.player.createManyAndReturn({
      data: claimCodes.map((claimCode) => ({ auctionId, claimCode })),
    }),

  findByClaimCode: (claimCode: string) =>
    prisma.player.findFirst({ where: { claimCode, deletedAt: null } }),

  findByAuctionAndProfile: (auctionId: string, profileId: string) =>
    prisma.player.findFirst({ where: { auctionId, profileId, deletedAt: null } }),

  createMany: (auctionId: string, players: { name: string; basePrice: number; photoUrl?: string }[]) =>
    prisma.player.createMany({ data: players.map((p) => ({ ...p, auctionId })) }),

  findById: (id: string) => prisma.player.findFirst({ where: { id, deletedAt: null }, include: { auction: true } }),

  listByAuction: (auctionId: string, status?: PlayerStatusValue, skip = 0, take = 50) =>
    prisma.player.findMany({
      where: { auctionId, deletedAt: null, ...(status ? { status } : {}) },
      orderBy: [{ sequenceOrder: "asc" }, { createdAt: "asc" }],
      include: { profile: profileSkills },
      skip,
      take,
    }),

  update: (id: string, data: Record<string, unknown>) => prisma.player.update({ where: { id }, data }),

  softDelete: (id: string, deletedById: string) =>
    prisma.player.update({ where: { id }, data: { deletedAt: new Date(), deletedById } }),

  nextPending: (auctionId: string) =>
    prisma.player.findFirst({
      where: { auctionId, status: "pending", deletedAt: null },
      orderBy: [{ sequenceOrder: "asc" }, { createdAt: "asc" }],
    }),
};
