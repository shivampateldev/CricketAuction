import { prisma } from "../db/prisma";
import { PLAYER_STATUS } from "../constants/auctionStatus";
import { ConflictError, NotFoundError, AuthorizationError } from "../utils/errors";

export interface RtmOfferResult {
  eligible: boolean;
  player: any;
  rtmTeamId?: string;
  rtmTeamName?: string;
  highestBidderTeamId?: string;
  matchedAmount?: number;
  expiresAt?: Date;
}

export const rtmEngine = {
  /**
   * Checks if a player whose bidding timer just expired is eligible for RTM.
   * If eligible, atomically transitions the player to `rtm_pending` and sets `rtmExpiresAt`.
   */
  async checkAndOfferRtm(playerId: string, rtmWindowSeconds = 20): Promise<RtmOfferResult> {
    return prisma.$transaction(async (tx) => {
      const players = await tx.$queryRaw<any[]>`
        SELECT * FROM "players" WHERE "id" = ${playerId} FOR UPDATE
      `;
      const player = players[0];
      if (!player) throw new NotFoundError("Player not found");

      if (player.status !== PLAYER_STATUS.ON_BLOCK) {
        return { eligible: false, player };
      }

      const highestTeamId: string | null = player.current_bid_team_id;
      const highestAmount = player.current_bid_amount ? Number(player.current_bid_amount) : 0;

      // No bids -> cannot trigger RTM
      if (!highestTeamId || highestAmount <= 0) {
        return { eligible: false, player };
      }

      // Must have RTM eligibility and a mapped previous team
      if (!player.rtm_eligible || !player.previous_team_id) {
        return { eligible: false, player };
      }

      // If the previous team IS the highest bidder, no RTM needed
      if (player.previous_team_id === highestTeamId) {
        return { eligible: false, player };
      }

      // Lock the previous team row to check RTM cards & purse
      const teams = await tx.$queryRaw<any[]>`
        SELECT * FROM "teams" WHERE "id" = ${player.previous_team_id} FOR UPDATE
      `;
      const rtmTeam = teams[0];
      if (!rtmTeam || rtmTeam.rtm_cards_remaining <= 0) {
        return { eligible: false, player };
      }

      if (Number(rtmTeam.remaining_purse) < highestAmount) {
        return { eligible: false, player };
      }

      const expiresAt = new Date(Date.now() + rtmWindowSeconds * 1000);
      const updated = await tx.player.update({
        where: { id: playerId },
        data: {
          status: PLAYER_STATUS.RTM_PENDING,
          rtmStatus: "pending",
          rtmTeamId: rtmTeam.id,
          rtmExpiresAt: expiresAt,
        },
      });

      return {
        eligible: true,
        player: updated,
        rtmTeamId: rtmTeam.id,
        rtmTeamName: rtmTeam.name,
        highestBidderTeamId: highestTeamId,
        matchedAmount: highestAmount,
        expiresAt,
      };
    });
  },

  /**
   * Exercises RTM for a player in `rtm_pending` state.
   * Uses row-level locking on player and team to prevent race conditions,
   * double RTM usage, or invalid purse deductions.
   */
  async exerciseRtm(auctionId: string, playerId: string, actorUserId: string) {
    return prisma.$transaction(async (tx) => {
      const players = await tx.$queryRaw<any[]>`
        SELECT * FROM "players" WHERE "id" = ${playerId} AND "auction_id" = ${auctionId} FOR UPDATE
      `;
      const player = players[0];
      if (!player) throw new NotFoundError("Player not found");

      const isRtmPending = player.status === PLAYER_STATUS.RTM_PENDING && player.rtm_status === "pending";
      const isLiveEligible =
        player.status === PLAYER_STATUS.ON_BLOCK &&
        Boolean(player.rtm_eligible) &&
        Boolean(player.previous_team_id) &&
        Boolean(player.current_bid_team_id) &&
        player.current_bid_team_id !== player.previous_team_id;

      if (!isRtmPending && !isLiveEligible) {
        throw new ConflictError("Player is not available for RTM");
      }

      if (isRtmPending && player.rtm_expires_at && new Date(player.rtm_expires_at).getTime() < Date.now()) {
        throw new ConflictError("RTM decision window has expired");
      }

      const rtmTeamId: string | null = isRtmPending ? player.rtm_team_id : player.previous_team_id;
      if (!rtmTeamId) throw new ConflictError("No eligible RTM team");

      const teams = await tx.$queryRaw<any[]>`
        SELECT * FROM "teams" WHERE "id" = ${rtmTeamId} FOR UPDATE
      `;
      const team = teams[0];
      if (!team) throw new NotFoundError("RTM team not found");

      if (team.leader_id !== actorUserId) {
        throw new AuthorizationError("Only the eligible team leader can exercise RTM");
      }

      if (team.rtm_cards_remaining <= 0) {
        throw new ConflictError("No RTM cards remaining for this team");
      }

      const matchedPrice = Number(player.current_bid_amount ?? 0);
      if (matchedPrice <= 0) {
        throw new ConflictError("Invalid matched bid amount");
      }

      if (Number(team.remaining_purse) < matchedPrice) {
        throw new ConflictError("Insufficient remaining purse to exercise RTM");
      }

      // Deduct purse and RTM card
      await tx.team.update({
        where: { id: team.id },
        data: {
          remainingPurse: { decrement: matchedPrice },
          rtmCardsRemaining: { decrement: 1 },
        },
      });

      const updatedPlayer = await tx.player.update({
        where: { id: playerId },
        data: {
          status: PLAYER_STATUS.SOLD,
          soldToTeamId: team.id,
          soldPrice: matchedPrice,
          rtmStatus: "exercised",
        },
      });

      await tx.auditLog.create({
        data: {
          auctionId,
          actorId: actorUserId,
          action: "rtm.exercised",
          targetType: "player",
          targetId: playerId,
          metadata: { teamId: team.id, teamName: team.name, matchedPrice },
        },
      });

      return { player: updatedPlayer, teamId: team.id, teamName: team.name, matchedPrice };
    });
  },

  /**
   * Declines or expires RTM, assigning the player to the original highest bidder.
   */
  async declineOrExpireRtm(
    auctionId: string,
    playerId: string,
    actorUserId: string | null,
    reason: "declined" | "expired",
  ) {
    return prisma.$transaction(async (tx) => {
      const players = await tx.$queryRaw<any[]>`
        SELECT * FROM "players" WHERE "id" = ${playerId} AND "auction_id" = ${auctionId} FOR UPDATE
      `;
      const player = players[0];
      if (!player) throw new NotFoundError("Player not found");

      if (player.status !== PLAYER_STATUS.RTM_PENDING || player.rtm_status !== "pending") {
        throw new ConflictError("Player is not in RTM pending state");
      }

      if (reason === "declined" && actorUserId) {
        const rtmTeams = await tx.$queryRaw<any[]>`
          SELECT * FROM "teams" WHERE "id" = ${player.rtm_team_id}
        `;
        const rtmTeam = rtmTeams[0];
        if (!rtmTeam || rtmTeam.leader_id !== actorUserId) {
          throw new AuthorizationError("Only the eligible team leader can decline RTM");
        }
      }

      const winningTeamId: string = player.current_bid_team_id;
      const winningPrice = Number(player.current_bid_amount ?? 0);

      await tx.team.update({
        where: { id: winningTeamId },
        data: { remainingPurse: { decrement: winningPrice } },
      });

      const updatedPlayer = await tx.player.update({
        where: { id: playerId },
        data: {
          status: PLAYER_STATUS.SOLD,
          soldToTeamId: winningTeamId,
          soldPrice: winningPrice,
          rtmStatus: reason,
        },
      });

      if (actorUserId) {
        await tx.auditLog.create({
          data: {
            auctionId,
            actorId: actorUserId,
            action: `rtm.${reason}`,
            targetType: "player",
            targetId: playerId,
            metadata: {
              rtmTeamId: player.rtm_team_id,
              winningTeamId,
              winningPrice,
            },
          },
        });
      }

      return { player: updatedPlayer, winningTeamId, winningPrice };
    });
  },
};
