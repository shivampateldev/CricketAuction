import { prisma } from "../../db/prisma";

// Shared include: team names + innings (ordered) + the owning auction's adminId
// for the service-layer ownership check.
const matchInclude = {
  teamA: { select: { id: true, name: true } },
  teamB: { select: { id: true, name: true } },
  innings: { orderBy: { inningsNo: "asc" as const } },
  scorer: { select: { id: true, email: true, name: true } },
  tournament: { select: { id: true, auctionId: true, auction: { select: { adminId: true } } } },
};

export const matchRepository = {
  create: (data: {
    tournamentId: string;
    teamAId: string;
    teamBId: string;
    scheduledAt?: Date;
    createdById: string;
  }) => prisma.match.create({ data, include: matchInclude }),

  findById: (id: string) =>
    prisma.match.findFirst({ where: { id, deletedAt: null }, include: matchInclude }),

  // Matches a user is assigned to score (their scorer entry point, C2).
  findByScorer: (scorerId: string) =>
    prisma.match.findMany({
      where: { scorerId, deletedAt: null },
      orderBy: { createdAt: "asc" },
      include: matchInclude,
    }),

  update: (id: string, data: Record<string, unknown>) =>
    prisma.match.update({ where: { id }, data, include: matchInclude }),

  findInnings: (matchId: string, inningsNo: number) =>
    prisma.matchInnings.findUnique({ where: { matchId_inningsNo: { matchId, inningsNo } } }),

  currentInnings: (matchId: string) =>
    prisma.matchInnings.findFirst({ where: { matchId, closed: false }, orderBy: { inningsNo: "desc" } }),

  createInnings: (data: {
    matchId: string;
    inningsNo: number;
    battingTeamId: string;
    bowlingTeamId: string;
    target?: number;
  }) => prisma.matchInnings.create({ data }),

  updateInnings: (id: string, data: Record<string, unknown>) =>
    prisma.matchInnings.update({ where: { id }, data }),
};
