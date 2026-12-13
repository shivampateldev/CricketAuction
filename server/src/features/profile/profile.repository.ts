import { prisma } from "../../db/prisma";
import type { PlayerProfileStatus } from "@prisma/client";

export const profileRepository = {
  create: (data: { userId: string; displayName?: string; createdById?: string }) =>
    prisma.playerProfile.create({ data }),

  findById: (id: string) => prisma.playerProfile.findFirst({ where: { id, deletedAt: null } }),

  findByUserId: (userId: string) =>
    prisma.playerProfile.findFirst({ where: { userId, deletedAt: null } }),

  list: (filters: { status?: PlayerProfileStatus; search?: string }, skip = 0, take = 100) =>
    prisma.playerProfile.findMany({
      where: {
        deletedAt: null,
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.search
          ? { displayName: { contains: filters.search, mode: "insensitive" as const } }
          : {}),
      },
      orderBy: { createdAt: "desc" },
      skip,
      take,
    }),

  update: (id: string, data: Record<string, unknown>) =>
    prisma.playerProfile.update({ where: { id }, data }),
};
