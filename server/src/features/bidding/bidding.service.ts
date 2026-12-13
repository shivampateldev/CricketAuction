import { prisma } from "../../db/prisma";
import { bidEngine } from "../../engines/bidEngine";
import { winnerEngine } from "../../engines/winnerEngine";
import { rtmEngine } from "../../engines/rtmEngine";
import { timerEngine } from "../../engines/timerEngine";
import { realtimeEngine } from "../../engines/realtimeEngine";
import { biddingRepository } from "./bidding.repository";
import { playerRepository } from "../player/player.repository";
import { auctionRepository } from "../auction/auction.repository";
import { teamRepository } from "../team/team.repository";
import { auctionService } from "../auction/auction.service";
import { AUCTION_STATUS, PLAYER_STATUS } from "../../constants/auctionStatus";
import { NotFoundError, AuthorizationError, ConflictError } from "../../utils/errors";
import { AuctionRules } from "../../engines/auctionRules.types";

const NEXT_PLAYER_PAUSE_MS = 3000; // brief pause so spectators register the sold/unsold result

const getTimerSeconds = (rules: unknown): number => ((rules as AuctionRules)?.timerSeconds ?? 30);

export const biddingService = {
  async advanceToNextPlayer(auctionId: string, adminId: string, playerId?: string) {
    const auction = await auctionRepository.findById(auctionId);
    if (!auction) throw new NotFoundError("Auction not found");
    if (auction.adminId !== adminId) throw new AuthorizationError("You do not own this auction");
    if (auction.status !== AUCTION_STATUS.LIVE) {
      throw new ConflictError("Auction must be live to advance players");
    }

    let next;
    if (playerId) {
      next = await playerRepository.findById(playerId);
      if (!next) throw new NotFoundError("Player not found");
      if (next.auctionId !== auctionId) throw new AuthorizationError("Player does not belong to this auction");
      if (next.status !== PLAYER_STATUS.PENDING) throw new ConflictError("Player is not available (not pending)");
    } else {
      next = await playerRepository.nextPending(auctionId);
      if (!next) {
        await auctionService.end(auctionId, adminId);
        return { ended: true };
      }
    }

    const updated = await playerRepository.update(next.id, { status: PLAYER_STATUS.ON_BLOCK });
    const timerSeconds = getTimerSeconds(auction.rules);

    realtimeEngine.broadcast(auctionId, "auction:player-on-block", {
      player: updated,
      timerSeconds,
    });

    timerEngine.start(auctionId, timerSeconds, () => {
      this.handleTimerExpiry(auctionId, next.id).catch(() => undefined);
    });

    return { ended: false, player: updated };
  },

  async handleTimerExpiry(auctionId: string, playerId: string) {
    const rtmWindowSeconds = 20;
    const rtmOffer = await rtmEngine.checkAndOfferRtm(playerId, rtmWindowSeconds).catch(() => null);

    if (rtmOffer?.eligible) {
      realtimeEngine.broadcast(auctionId, "rtm:available", {
        auctionId,
        playerId,
        player: rtmOffer.player,
        rtmTeamId: rtmOffer.rtmTeamId,
        rtmTeamName: rtmOffer.rtmTeamName,
        highestBidderTeamId: rtmOffer.highestBidderTeamId,
        matchedAmount: rtmOffer.matchedAmount,
        expiresAt: rtmOffer.expiresAt,
        timerSeconds: rtmWindowSeconds,
      });

      timerEngine.start(auctionId, rtmWindowSeconds, () => {
        this.handleRtmExpiry(auctionId, playerId).catch(() => undefined);
      });
      return;
    }

    const result = await winnerEngine.finalizeSale(playerId);

    realtimeEngine.broadcast(auctionId, result.outcome === "sold" ? "player:sold" : "player:unsold", {
      player: result.player,
    });

    await this.scheduleNextAfterSale(auctionId);
  },

  async scheduleNextAfterSale(auctionId: string) {
    const auction = await auctionRepository.findById(auctionId);
    const pauseAfterSold = (auction?.rules as AuctionRules)?.pauseAfterSold ?? false;

    setTimeout(() => {
      if (pauseAfterSold) {
        realtimeEngine.broadcast(auctionId, "auction:waiting-for-pick", { auctionId });
      } else {
        this.autoAdvance(auctionId).catch(() => undefined);
      }
    }, NEXT_PLAYER_PAUSE_MS);
  },

  async exerciseRtm(auctionId: string, playerId: string, userId: string) {
    timerEngine.clear(auctionId);
    const res = await rtmEngine.exerciseRtm(auctionId, playerId, userId);
    realtimeEngine.broadcast(auctionId, "rtm:exercised", {
      auctionId,
      playerId,
      teamId: res.teamId,
      teamName: res.teamName,
      matchedPrice: res.matchedPrice,
      player: res.player,
    });
    realtimeEngine.broadcast(auctionId, "player:sold", { player: res.player, rtm: true });
    await this.scheduleNextAfterSale(auctionId);
    return res;
  },

  async declineRtm(auctionId: string, playerId: string, userId: string) {
    timerEngine.clear(auctionId);
    const res = await rtmEngine.declineOrExpireRtm(auctionId, playerId, userId, "declined");
    realtimeEngine.broadcast(auctionId, "rtm:declined", {
      auctionId,
      playerId,
      winningTeamId: res.winningTeamId,
      winningPrice: res.winningPrice,
      player: res.player,
    });
    realtimeEngine.broadcast(auctionId, "player:sold", { player: res.player });
    await this.scheduleNextAfterSale(auctionId);
    return res;
  },

  async handleRtmExpiry(auctionId: string, playerId: string) {
    const res = await rtmEngine.declineOrExpireRtm(auctionId, playerId, null, "expired");
    realtimeEngine.broadcast(auctionId, "rtm:expired", {
      auctionId,
      playerId,
      winningTeamId: res.winningTeamId,
      winningPrice: res.winningPrice,
      player: res.player,
    });
    realtimeEngine.broadcast(auctionId, "player:sold", { player: res.player });
    await this.scheduleNextAfterSale(auctionId);
    return res;
  },

  async autoAdvance(auctionId: string) {
    const auction = await auctionRepository.findById(auctionId);
    if (!auction || auction.status !== AUCTION_STATUS.LIVE) return;

    const next = await playerRepository.nextPending(auctionId);
    if (!next) {
      await auctionRepository.setStatus(auctionId, AUCTION_STATUS.COMPLETED, { endedAt: new Date() });
      realtimeEngine.broadcast(auctionId, "auction:ended", { auctionId });
      return;
    }

    const updated = await playerRepository.update(next.id, { status: PLAYER_STATUS.ON_BLOCK });
    const timerSeconds = getTimerSeconds(auction.rules);

    realtimeEngine.broadcast(auctionId, "auction:player-on-block", { player: updated, timerSeconds });
    timerEngine.start(auctionId, timerSeconds, () => {
      this.handleTimerExpiry(auctionId, next.id).catch(() => undefined);
    });
  },

  async placeBid(auctionId: string, playerId: string, userId: string, amount: number) {
    const team = await teamRepository.findByLeader(auctionId, userId);
    if (!team) throw new AuthorizationError("You are not a team leader in this auction");

    const result = await bidEngine.placeBid({
      auctionId,
      playerId,
      teamId: team.id,
      placedById: userId,
      amount,
    });

    // Reuse the auction's already-known timer length (set when this player went
    // on the block) instead of a redundant DB round-trip on every single bid.
    let timerSeconds = timerEngine.getDuration(auctionId);
    if (timerSeconds === undefined) {
      const auction = await auctionRepository.findById(auctionId);
      timerSeconds = getTimerSeconds(auction?.rules);
    }
    timerEngine.reset(auctionId, timerSeconds, () => {
      this.handleTimerExpiry(auctionId, playerId).catch(() => undefined);
    });

    realtimeEngine.broadcast(auctionId, "bid:accepted", {
      playerId,
      teamId: team.id,
      teamName: team.name,
      amount,
      timerSeconds,
    });

    return result;
  },

  history: (auctionId: string, cursor: string | undefined, limit = 50) =>
    biddingRepository.history(auctionId, cursor, limit),

  async overrideSold(auctionId: string, playerId: string, adminId: string, teamId: string, price: number, reason: string) {
    const auction = await auctionRepository.findById(auctionId);
    if (!auction) throw new NotFoundError("Auction not found");
    if (auction.adminId !== adminId) throw new AuthorizationError("You do not own this auction");

    const updated = await prisma.$transaction(async (tx) => {
      const player = await tx.player.update({
        where: { id: playerId },
        data: { status: PLAYER_STATUS.SOLD, soldToTeamId: teamId, soldPrice: price },
      });
      await tx.auditLog.create({
        data: {
          auctionId,
          actorId: adminId,
          action: "player.override_sold",
          targetType: "player",
          targetId: playerId,
          reason,
          metadata: { teamId, price },
        },
      });
      return player;
    });

    realtimeEngine.broadcast(auctionId, "player:sold", { player: updated, override: true });
    return updated;
  },

  async markUnsold(auctionId: string, playerId: string, adminId: string, reason: string) {
    const auction = await auctionRepository.findById(auctionId);
    if (!auction) throw new NotFoundError("Auction not found");
    if (auction.adminId !== adminId) throw new AuthorizationError("You do not own this auction");

    const updated = await prisma.$transaction(async (tx) => {
      const player = await tx.player.update({ where: { id: playerId }, data: { status: PLAYER_STATUS.UNSOLD } });
      await tx.auditLog.create({
        data: {
          auctionId,
          actorId: adminId,
          action: "player.mark_unsold",
          targetType: "player",
          targetId: playerId,
          reason,
        },
      });
      return player;
    });

    realtimeEngine.broadcast(auctionId, "player:unsold", { player: updated, override: true });
    return updated;
  },
};
