import { teamRepository } from "./team.repository";
import { auctionRepository } from "../auction/auction.repository";
import { generateJoinCode } from "../../utils/joinCode";
import { AUCTION_STATUS } from "../../constants/auctionStatus";
import { NotFoundError, AuthorizationError, ConflictError } from "../../utils/errors";
import { CreateTeamInput } from "../../validation/team.schema";

const assertAuctionOwner = async (auctionId: string, adminId: string) => {
  const auction = await auctionRepository.findById(auctionId);
  if (!auction) throw new NotFoundError("Auction not found");
  if (auction.adminId !== adminId) throw new AuthorizationError("You do not own this auction");
  return auction;
};

const assertDraftOrReady = (status: string) => {
  if (status !== AUCTION_STATUS.DRAFT && status !== AUCTION_STATUS.READY) {
    throw new ConflictError("Teams can only be modified before the auction goes live");
  }
};

export const teamService = {
  // Leader identity is just a name at creation time (joinCode below is how
  // that named leader actually claims the seat and starts bidding — no
  // pre-existing account required, per the "no auth" pivot).
  async create(auctionId: string, adminId: string, input: CreateTeamInput) {
    const auction = await assertAuctionOwner(auctionId, adminId);
    assertDraftOrReady(auction.status);

    const existing = await teamRepository.findByName(auctionId, input.name);
    if (existing) throw new ConflictError("A team with this name already exists in this auction");

    return teamRepository.create({
      auctionId,
      name: input.name,
      leaderName: input.leaderName,
      leaderPhotoUrl: input.leaderPhotoUrl,
      joinCode: generateJoinCode(),
      startingPurse: input.startingPurse,
    });
  },

  list: (auctionId: string) => teamRepository.listByAuction(auctionId),

  async update(teamId: string, adminId: string, input: Record<string, unknown>) {
    const team = await teamRepository.findById(teamId);
    if (!team) throw new NotFoundError("Team not found");
    if (team.auction.adminId !== adminId) throw new AuthorizationError("You do not own this auction");
    assertDraftOrReady(team.auction.status);

    return teamRepository.update(teamId, input);
  },

  async remove(teamId: string, adminId: string) {
    const team = await teamRepository.findById(teamId);
    if (!team) throw new NotFoundError("Team not found");
    if (team.auction.adminId !== adminId) throw new AuthorizationError("You do not own this auction");
    assertDraftOrReady(team.auction.status);

    return teamRepository.softDelete(teamId, adminId);
  },
};
