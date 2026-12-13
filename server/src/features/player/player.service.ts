import { playerRepository } from "./player.repository";
import { auctionRepository } from "../auction/auction.repository";
import { profileService } from "../profile/profile.service";
import { generateJoinCode } from "../../utils/joinCode";
import { AUCTION_STATUS } from "../../constants/auctionStatus";
import { ROLES } from "../../constants/roles";
import { NotFoundError, AuthorizationError, ConflictError } from "../../utils/errors";
import { CreatePlayerInput } from "../../validation/player.schema";

const MAX_SLOTS_PER_CALL = 500;

const assertOwner = async (auctionId: string, adminId: string) => {
  const auction = await auctionRepository.findById(auctionId);
  if (!auction) throw new NotFoundError("Auction not found");
  if (auction.adminId !== adminId) throw new AuthorizationError("You do not own this auction");
  return auction;
};

const assertEditable = async (auctionId: string, adminId: string) => {
  const auction = await assertOwner(auctionId, adminId);
  if (auction.status !== AUCTION_STATUS.DRAFT && auction.status !== AUCTION_STATUS.READY) {
    throw new ConflictError("Players can only be modified before the auction goes live");
  }
  return auction;
};

export const playerService = {
  // Roster redesign: generate N blank slots, each with a claim code to hand out.
  async generateSlots(auctionId: string, adminId: string, count: number) {
    await assertEditable(auctionId, adminId);
    const n = Math.min(Math.max(1, count), MAX_SLOTS_PER_CALL);
    return playerRepository.createSlots(
      auctionId,
      Array.from({ length: n }, () => generateJoinCode()),
    );
  },

  // A user claims a slot code → joins that auction as a player, linking (or
  // creating) their single global profile. One slot per user per auction.
  async claimSlot(claimCode: string, userId: string) {
    const slot = await playerRepository.findByClaimCode(claimCode);
    if (!slot) throw new NotFoundError("Invalid player code");

    const auction = await auctionRepository.findById(slot.auctionId);
    if (!auction) throw new NotFoundError("Auction not found");
    if (auction.status === AUCTION_STATUS.LIVE || auction.status === AUCTION_STATUS.COMPLETED) {
      throw new ConflictError("This auction has already started");
    }
    if (slot.profileId) throw new ConflictError("This player slot is already taken");

    const profile = await profileService.getOrCreateForUser(userId);
    const already = await playerRepository.findByAuctionAndProfile(slot.auctionId, profile.id);
    if (already) throw new ConflictError("You've already joined this auction");

    await playerRepository.update(slot.id, { profileId: profile.id });
    await auctionRepository.addParticipant(slot.auctionId, userId, ROLES.PLAYER);

    return { auctionId: slot.auctionId, playerId: slot.id, profileId: profile.id };
  },

  // Organizer's roster view — slots WITH claim codes + their linked profiles.
  async roster(auctionId: string, adminId: string) {
    await assertOwner(auctionId, adminId);
    return playerRepository.listByAuction(auctionId, undefined, 0, 1000);
  },

  // Legacy manual add (name-based) — an escape hatch to add a player directly.
  async create(auctionId: string, adminId: string, input: CreatePlayerInput) {
    await assertEditable(auctionId, adminId);
    return playerRepository.create({
      auctionId,
      name: input.name,
      basePrice: input.basePrice,
      photoUrl: input.photoUrl,
      metadata: input.metadata,
    });
  },

  async bulkImport(auctionId: string, adminId: string, players: CreatePlayerInput[]) {
    await assertEditable(auctionId, adminId);
    let imported = 0;
    for (const p of players) {
      await playerRepository.create({
        auctionId,
        name: p.name,
        basePrice: p.basePrice,
        photoUrl: p.photoUrl,
        metadata: p.metadata,
      });
      imported += 1;
    }
    return { imported, total: players.length };
  },

  // Public list (live auction / results) — strips claim codes so participants
  // can't grab an unclaimed slot's code.
  async list(auctionId: string, status?: string, page = 1, pageSize = 500) {
    const players = await playerRepository.listByAuction(
      auctionId,
      status as never,
      (page - 1) * pageSize,
      pageSize,
    );
    return players.map((p) => {
      const copy: Record<string, unknown> = { ...p };
      delete copy.claimCode;
      return copy;
    });
  },

  async update(playerId: string, adminId: string, input: Record<string, unknown>) {
    const player = await playerRepository.findById(playerId);
    if (!player) throw new NotFoundError("Player not found");
    if (player.auction.adminId !== adminId) throw new AuthorizationError("You do not own this auction");
    if (player.status === "sold") throw new ConflictError("Cannot edit a player that has already been sold");

    return playerRepository.update(playerId, input);
  },

  async remove(playerId: string, adminId: string) {
    const player = await playerRepository.findById(playerId);
    if (!player) throw new NotFoundError("Player not found");
    if (player.auction.adminId !== adminId) throw new AuthorizationError("You do not own this auction");
    if (player.status === "sold") throw new ConflictError("Cannot remove a player that has already been sold");

    return playerRepository.softDelete(playerId, adminId);
  },
};
