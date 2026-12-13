import { prisma } from "../../db/prisma";

export const teamRepository = {
  create: (data: {
    auctionId: string;
    name: string;
    leaderName: string;
    leaderPhotoUrl?: string;
    joinCode: string;
    startingPurse: number;
  }) =>
    prisma.team.create({
      data: { ...data, remainingPurse: data.startingPurse },
    }),

  findById: (id: string) => prisma.team.findFirst({ where: { id, deletedAt: null }, include: { auction: true } }),

  findByJoinCode: (joinCode: string) =>
    prisma.team.findFirst({ where: { joinCode, deletedAt: null }, include: { auction: true } }),

  listByAuction: (auctionId: string) =>
    prisma.team.findMany({
      where: { auctionId, deletedAt: null },
      orderBy: { createdAt: "asc" },
      include: { leader: { select: { id: true, name: true } } },
    }),

  update: (id: string, data: Record<string, unknown>) => prisma.team.update({ where: { id }, data }),

  claimLeader: (id: string, leaderId: string) => prisma.team.update({ where: { id }, data: { leaderId } }),

  softDelete: (id: string, deletedById: string) =>
    prisma.team.update({ where: { id }, data: { deletedAt: new Date(), deletedById } }),

  findByName: (auctionId: string, name: string) => prisma.team.findFirst({ where: { auctionId, name } }),

  findByLeader: (auctionId: string, leaderId: string) => prisma.team.findFirst({ where: { auctionId, leaderId } }),
};
