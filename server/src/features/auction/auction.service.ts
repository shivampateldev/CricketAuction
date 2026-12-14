import { auctionRepository } from "./auction.repository";
import { teamRepository } from "../team/team.repository";
import { playerRepository } from "../player/player.repository";
import { isProfileReady } from "../profile/profile.service";
import { auctionEngine } from "../../engines/auctionEngine";
import { realtimeEngine } from "../../engines/realtimeEngine";
import { timerEngine } from "../../engines/timerEngine";
import { generateJoinCode } from "../../utils/joinCode";
import { AUCTION_STATUS } from "../../constants/auctionStatus";
import { ROLES } from "../../constants/roles";
import { NotFoundError, AuthorizationError, ConflictError } from "../../utils/errors";
import { CreateAuctionInput, UpdateAuctionInput } from "../../validation/auction.schema";

const getOwnedOrThrow = async (auctionId: string, adminId: string) => {
  const auction = await auctionRepository.findById(auctionId);
  if (!auction) throw new NotFoundError("Auction not found");
  if (auction.adminId !== adminId) throw new AuthorizationError("You do not own this auction");
  return auction;
};

export const auctionService = {
  // The viewer join code is generated immediately at creation (not at publish)
  // so the creator can start sharing it right away — "create auction should
  // give a join code for viewers."
  create: (adminId: string, input: CreateAuctionInput) =>
    auctionRepository.create({
      adminId,
      name: input.name,
      sportType: input.sportType ?? "cricket",
      rules: input.rules ?? {},
      joinCode: generateJoinCode(),
    }),

  list: (adminId: string, page: number, pageSize: number) =>
    auctionRepository.listByAdmin(adminId, (page - 1) * pageSize, pageSize),

  async listJoined(userId: string, page: number, pageSize: number) {
    const participations = await auctionRepository.listJoined(userId, (page - 1) * pageSize, pageSize);
    return participations.map((p) => ({ ...p.auction, myRole: p.role }));
  },

  // myRole is the user's role WITHIN THIS AUCTION specifically (Phase 1 §4) —
  // not the same as their global User.role, which only describes the default
  // for auctions they create themselves. The frontend's role-conditional live
  // auction UI must key off this, not the global role.
  async get(auctionId: string, userId: string) {
    const auction = await auctionRepository.findById(auctionId);
    if (!auction) throw new NotFoundError("Auction not found");

    if (auction.adminId === userId) {
      return { ...auction, myRole: ROLES.ADMIN };
    }

    const participant = await auctionRepository.findParticipant(auctionId, userId);
    if (!participant) throw new AuthorizationError("You have not joined this auction");
    return { ...auction, myRole: participant.role };
  },

  async update(auctionId: string, adminId: string, input: UpdateAuctionInput) {
    const auction = await getOwnedOrThrow(auctionId, adminId);
    if (auction.status !== AUCTION_STATUS.DRAFT) {
      throw new ConflictError("Only draft auctions can be edited");
    }
    return auctionRepository.update(auctionId, input);
  },

  // Publish = finalize the roster (roster redesign). Slots whose player has
  // joined, rated (name + 6 skills), AND been priced are kept — their name/photo
  // snapshotted from the profile so the auction stays stable if the player later
  // edits it. Every other slot (unclaimed / incomplete / unpriced) is dropped.
  async publish(auctionId: string, adminId: string) {
    const auction = await getOwnedOrThrow(auctionId, adminId);
    if (auction.status === AUCTION_STATUS.READY) {
      return auction;
    }
    auctionEngine.assertTransition(auction.status, AUCTION_STATUS.READY);

    if (auction.teams.length < 2) {
      throw new ConflictError("At least two teams are required to publish an auction");
    }

    const slots = await playerRepository.listByAuction(auctionId, undefined, 0, 1000);
    let readyCount = 0;
    for (const slot of slots) {
      const isDirectPlayer = Boolean(slot.name?.trim()) && slot.basePrice != null;
      const isLegacyProfilePlayer = isProfileReady(slot.profile) && slot.basePrice != null;

      if (isDirectPlayer) {
        readyCount += 1;
      } else if (isLegacyProfilePlayer) {
        await playerRepository.update(slot.id, {
          name: slot.profile!.displayName,
          photoUrl: slot.profile!.photoUrl ?? null,
        });
        readyCount += 1;
      } else if (!slot.name && !slot.profileId) {
        // Only drop blank unclaimed slots from legacy slot generation
        await playerRepository.softDelete(slot.id, adminId);
      }
    }

    if (readyCount < 1) {
      throw new ConflictError("At least one player with a name and base price is required before you can publish");
    }

    return auctionRepository.setStatus(auctionId, AUCTION_STATUS.READY);
  },

  async start(auctionId: string, adminId: string) {
    const auction = await getOwnedOrThrow(auctionId, adminId);
    auctionEngine.assertTransition(auction.status, AUCTION_STATUS.LIVE);

    const updated = await auctionRepository.setStatus(auctionId, AUCTION_STATUS.LIVE, {
      startedAt: new Date(),
    });
    realtimeEngine.broadcast(auctionId, "auction:started", { auctionId });
    return updated;
  },

  async pause(auctionId: string, adminId: string) {
    const auction = await getOwnedOrThrow(auctionId, adminId);
    auctionEngine.assertTransition(auction.status, AUCTION_STATUS.PAUSED);

    const updated = await auctionRepository.setStatus(auctionId, AUCTION_STATUS.PAUSED);
    realtimeEngine.broadcast(auctionId, "auction:paused", { auctionId });
    return updated;
  },

  async resume(auctionId: string, adminId: string) {
    const auction = await getOwnedOrThrow(auctionId, adminId);
    auctionEngine.assertTransition(auction.status, AUCTION_STATUS.LIVE);

    const updated = await auctionRepository.setStatus(auctionId, AUCTION_STATUS.LIVE);
    realtimeEngine.broadcast(auctionId, "auction:resumed", { auctionId });
    return updated;
  },

  async end(auctionId: string, adminId: string) {
    const auction = await getOwnedOrThrow(auctionId, adminId);
    auctionEngine.assertTransition(auction.status, AUCTION_STATUS.COMPLETED);

    const updated = await auctionRepository.setStatus(auctionId, AUCTION_STATUS.COMPLETED, {
      endedAt: new Date(),
    });
    realtimeEngine.broadcast(auctionId, "auction:ended", { auctionId });
    return updated;
  },

  // Claim an existing team as its leader using the team join code.
  // Requires an authenticated user — no guest session is created here.
  async joinAsLeader(teamJoinCode: string, userId: string) {
    const team = await teamRepository.findByJoinCode(teamJoinCode);
    if (!team) throw new NotFoundError("Invalid team join code");
    if (team.auction.status === AUCTION_STATUS.COMPLETED) {
      throw new ConflictError("This auction has already ended");
    }
    if (team.leaderId && team.leaderId !== userId) {
      throw new ConflictError("This team already has a leader");
    }

    await teamRepository.claimLeader(team.id, userId);
    await auctionRepository.addParticipant(team.auctionId, userId, ROLES.TEAM_LEADER);

    return { auctionId: team.auctionId, teamId: team.id, teamName: team.name };
  },

  // The auction-level viewer code (generated at create) — read-only join.
  async joinAsViewer(viewerJoinCode: string, userId: string) {
    const auction = await auctionRepository.findByJoinCode(viewerJoinCode);
    if (!auction) throw new NotFoundError("Invalid join code");
    if (auction.status === AUCTION_STATUS.COMPLETED) {
      throw new ConflictError("This auction has already ended");
    }

    await auctionRepository.addParticipant(auction.id, userId, ROLES.VIEWER);

    return { auctionId: auction.id };
  },

  async snapshot(auctionId: string, userId: string) {
    return this.get(auctionId, userId);
  },

  // Reconstructs "what's happening right now" for a client that's joining
  // (or rejoining) the socket room after the player already went on the
  // block — otherwise they'd see nothing until the *next* bid/player event.
  async liveState(auctionId: string) {
    const player = await playerRepository.findOnBlock(auctionId);
    if (!player) return { player: null, lastBid: null, timerSeconds: null, totalSeconds: null };

    const lastBid = player.currentBidTeamId
      ? {
          teamId: player.currentBidTeamId,
          teamName: player.currentBidTeam?.name ?? "",
          amount: Number(player.currentBidAmount),
        }
      : null;

    return {
      player,
      lastBid,
      timerSeconds: timerEngine.remainingSeconds(auctionId),
      totalSeconds: timerEngine.getDuration(auctionId) ?? timerEngine.remainingSeconds(auctionId),
    };
  },

  async results(auctionId: string) {
    const auction = await auctionRepository.findById(auctionId);
    if (!auction) throw new NotFoundError("Auction not found");
    if (auction.status !== AUCTION_STATUS.COMPLETED) {
      throw new ConflictError("Results are only available once the auction has ended");
    }
    const summary = await auctionRepository.resultsSummary(auctionId);
    return { ...summary, auctionName: auction.name };
  },
};
