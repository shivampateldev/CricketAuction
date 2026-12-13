import { prisma } from "../../db/prisma";

export const biddingRepository = {
  history: (auctionId: string, cursor: string | undefined, take: number) =>
    prisma.bid.findMany({
      where: { auctionId },
      orderBy: { createdAt: "desc" },
      take,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
      include: { player: true, team: true, placedBy: true },
    }),
};
