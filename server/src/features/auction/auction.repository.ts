import { prisma } from "../../db/prisma";
import { AuctionStatusValue } from "../../constants/auctionStatus";

export const auctionRepository = {
  create: (data: { adminId: string; name: string; sportType: string; rules: object; joinCode: string }) =>
    prisma.auction.create({ data, include: { teams: true, players: true } }),

  findById: (id: string) =>
    prisma.auction.findFirst({
      where: { id, deletedAt: null },
      include: { teams: true, players: true },
    }),

  findByJoinCode: (joinCode: string) => prisma.auction.findFirst({ where: { joinCode, deletedAt: null } }),

  listByAdmin: (adminId: string, skip: number, take: number) =>
    prisma.auction.findMany({
      where: { adminId, deletedAt: null },
      orderBy: { createdAt: "desc" },
      skip,
      take,
    }),

  update: (id: string, data: Record<string, unknown>) => prisma.auction.update({ where: { id }, data }),

  setStatus: (id: string, status: AuctionStatusValue, extra: Record<string, unknown> = {}) =>
    prisma.auction.update({ where: { id }, data: { status, ...extra } }),

  addParticipant: (
    auctionId: string,
    userId: string,
    role: "admin" | "team_leader" | "viewer" | "player" | "scorer",
  ) =>
    prisma.auctionParticipant.upsert({
      where: { auctionId_userId: { auctionId, userId } },
      update: { role },
      create: { auctionId, userId, role },
    }),

  findParticipant: (auctionId: string, userId: string) =>
    prisma.auctionParticipant.findUnique({ where: { auctionId_userId: { auctionId, userId } } }),

  // Auctions a non-admin (team leader/viewer) has joined — distinct from
  // listByAdmin, which only returns auctions this user organizes themselves.
  listJoined: (userId: string, skip: number, take: number) =>
    prisma.auctionParticipant.findMany({
      where: { userId },
      include: { auction: true },
      orderBy: { joinedAt: "desc" },
      skip,
      take,
    }),

  resultsSummary: async (auctionId: string) => {
    const [teams, unsoldPlayers] = await Promise.all([
      prisma.team.findMany({
        where: { auctionId },
        include: {
          playersBought: {
            where: { deletedAt: null },
            orderBy: { soldPrice: "desc" },
          },
        },
      }),
      prisma.player.findMany({
        where: { auctionId, status: "unsold", deletedAt: null },
        orderBy: [{ sequenceOrder: "asc" }, { createdAt: "asc" }],
      }),
    ]);
    // Sort teams by amount spent descending (biggest spender = champion)
    teams.sort((a, b) => {
      const spentA = Number(a.startingPurse) - Number(a.remainingPurse);
      const spentB = Number(b.startingPurse) - Number(b.remainingPurse);
      return spentB - spentA;
    });
    return { teams, unsoldPlayers };
  },
};
