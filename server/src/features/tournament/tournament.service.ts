import { tournamentRepository } from "./tournament.repository";
import { auctionRepository } from "../auction/auction.repository";
import { matchRepository } from "../match/match.repository";
import { NotFoundError, AuthorizationError, ConflictError } from "../../utils/errors";
import { CreateMatchInput } from "../../validation/tournament.schema";

const assertAuctionOwner = async (auctionId: string, adminId: string) => {
  const auction = await auctionRepository.findById(auctionId);
  if (!auction) throw new NotFoundError("Auction not found");
  if (auction.adminId !== adminId) throw new AuthorizationError("You do not own this auction");
  return auction;
};

export const tournamentService = {
  // One tournament per auction (v1) — it reuses that auction's teams.
  async create(auctionId: string, adminId: string, name: string) {
    await assertAuctionOwner(auctionId, adminId);
    const existing = await tournamentRepository.findByAuction(auctionId);
    if (existing) throw new ConflictError("This auction already has a tournament");
    return tournamentRepository.create({ auctionId, name, createdById: adminId });
  },

  async get(id: string) {
    const tournament = await tournamentRepository.findById(id);
    if (!tournament) throw new NotFoundError("Tournament not found");
    return tournament;
  },

  getByAuction: (auctionId: string) => tournamentRepository.findByAuction(auctionId),

  // Points table, derived on read from completed/abandoned matches (2.0 Phase C2):
  // win = 2, tie/no-result = 1, loss = 0. Sorted by points, then wins.
  async standings(id: string) {
    const tournament = await tournamentRepository.findById(id);
    if (!tournament) throw new NotFoundError("Tournament not found");
    const auction = await auctionRepository.findById(tournament.auctionId);

    const table = new Map<string, { teamId: string; name: string; played: number; won: number; lost: number; tied: number; points: number }>();
    for (const t of auction?.teams ?? []) {
      table.set(t.id, { teamId: t.id, name: t.name, played: 0, won: 0, lost: 0, tied: 0, points: 0 });
    }

    for (const m of tournament.matches) {
      if (m.status !== "completed" && m.status !== "abandoned") continue;
      const a = table.get(m.teamAId);
      const b = table.get(m.teamBId);
      if (!a || !b) continue;
      a.played += 1;
      b.played += 1;
      if (m.status === "abandoned" || !m.winnerTeamId) {
        a.tied += 1; b.tied += 1; a.points += 1; b.points += 1;
      } else {
        const winner = m.winnerTeamId === a.teamId ? a : b;
        const loser = m.winnerTeamId === a.teamId ? b : a;
        winner.won += 1; winner.points += 2; loser.lost += 1;
      }
    }

    const standings = [...table.values()].sort((x, y) => y.points - x.points || y.won - x.won);
    return { tournamentId: id, name: tournament.name, standings };
  },

  async createMatch(tournamentId: string, adminId: string, input: CreateMatchInput) {
    const tournament = await tournamentRepository.findById(tournamentId);
    if (!tournament) throw new NotFoundError("Tournament not found");
    if (tournament.auction.adminId !== adminId) {
      throw new AuthorizationError("You do not own this tournament");
    }
    if (input.teamAId === input.teamBId) throw new ConflictError("A match needs two different teams");

    const auction = await auctionRepository.findById(tournament.auctionId);
    const teamIds = new Set((auction?.teams ?? []).map((t) => t.id));
    if (!teamIds.has(input.teamAId) || !teamIds.has(input.teamBId)) {
      throw new ConflictError("Both teams must belong to this tournament's auction");
    }

    return matchRepository.create({
      tournamentId,
      teamAId: input.teamAId,
      teamBId: input.teamBId,
      scheduledAt: input.scheduledAt ? new Date(input.scheduledAt) : undefined,
      createdById: adminId,
    });
  },
};
