import { useEffect, useRef } from "react";
import { getSocket } from "../services/socketClient";
import { useAuthStore } from "../state/authStore";
import { useLiveAuctionStore } from "../state/liveAuctionStore";

// Joins the auction-scoped socket room and translates raw socket events into
// realtime-store updates (Phase 2 §9, Phase 3 §8). Components only ever read
// from useLiveAuctionStore — they never touch the socket directly.
export const useAuctionSocket = (auctionId) => {
  const accessToken = useAuthStore((s) => s.accessToken);
  const socketRef = useRef(null);

  useEffect(() => {
    if (!auctionId || !accessToken) return undefined;

    const socket = getSocket(accessToken);
    socketRef.current = socket;
    socket.connect();

    socket.emit("auction:join", { auctionId }, (ack) => {
      if (!ack?.ok) {
        console.error("Failed to join auction room:", ack?.error);
        return;
      }
      // Catch up on a player already mid-bid (e.g. a leader joining after
      // the "player-on-block" broadcast already fired) instead of showing
      // "waiting" until the next live event.
      if (ack.data?.liveState?.player) {
        useLiveAuctionStore.getState().hydrate(ack.data.liveState);
      }
    });

    const onPlayerOnBlock = ({ player, timerSeconds }) =>
      useLiveAuctionStore.getState().setPlayerOnBlock(player, timerSeconds);
    const onBidAccepted = (bid) => useLiveAuctionStore.getState().setBidAccepted(bid);
    const onSold = ({ player }) => useLiveAuctionStore.getState().setResult("sold", player);
    const onUnsold = ({ player }) => useLiveAuctionStore.getState().setResult("unsold", player);
    const onEnded = () => useLiveAuctionStore.getState().setAuctionEnded();
    const onWaitingForPick = () => useLiveAuctionStore.getState().setWaitingForPick();
    const onRtmAvailable = (offer) => useLiveAuctionStore.getState().setRtmOffer(offer);
    const onRtmResolved = () => useLiveAuctionStore.getState().clearRtmOffer();

    socket.on("auction:player-on-block", onPlayerOnBlock);
    socket.on("bid:accepted", onBidAccepted);
    socket.on("player:sold", onSold);
    socket.on("player:unsold", onUnsold);
    socket.on("auction:ended", onEnded);
    socket.on("auction:waiting-for-pick", onWaitingForPick);
    socket.on("rtm:available", onRtmAvailable);
    socket.on("rtm:exercised", onRtmResolved);
    socket.on("rtm:declined", onRtmResolved);
    socket.on("rtm:expired", onRtmResolved);

    return () => {
      socket.off("auction:player-on-block", onPlayerOnBlock);
      socket.off("bid:accepted", onBidAccepted);
      socket.off("player:sold", onSold);
      socket.off("player:unsold", onUnsold);
      socket.off("auction:ended", onEnded);
      socket.off("auction:waiting-for-pick", onWaitingForPick);
      socket.off("rtm:available", onRtmAvailable);
      socket.off("rtm:exercised", onRtmResolved);
      socket.off("rtm:declined", onRtmResolved);
      socket.off("rtm:expired", onRtmResolved);
      socket.disconnect();
      useLiveAuctionStore.getState().reset();
    };
  }, [auctionId, accessToken]);

  const placeBid = (playerId, amount) =>
    new Promise((resolve, reject) => {
      socketRef.current?.emit("bid:place", { auctionId, playerId, amount }, (ack) => {
        if (ack?.ok) resolve(ack);
        else reject(new Error(ack?.error ?? "Bid rejected"));
      });
    });

  const sendRtmDecision = (playerId, decision) =>
    new Promise((resolve, reject) => {
      socketRef.current?.emit("rtm:decision", { auctionId, playerId, decision }, (ack) => {
        if (ack?.ok) resolve(ack);
        else reject(new Error(ack?.error ?? "RTM decision failed"));
      });
    });

  return { placeBid, sendRtmDecision };
};
