import { prisma } from "../../db/prisma";

export const tournamentRepository = {
  create: (data: { auctionId: string; name: string; createdById: string }) =>
    prisma.tournament.create({ data }),

  findByAuction: (auctionId: string) =>
    prisma.tournament.findFirst({ where: { auctionId, deletedAt: null } }),

  findById: (id: string) =>
    prisma.tournament.findFirst({
      where: { id, deletedAt: null },
      include: {
        auction: { select: { adminId: true } },
        matches: {
          where: { deletedAt: null },
          orderBy: { createdAt: "asc" },
          include: {
            teamA: { select: { id: true, name: true } },
            teamB: { select: { id: true, name: true } },
            scorer: { select: { id: true, email: true } },
          },
        },
      },
    }),

  update: (id: string, data: Record<string, unknown>) =>
    prisma.tournament.update({ where: { id }, data }),
};
