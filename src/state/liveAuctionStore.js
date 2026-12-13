import { create } from "zustand";

// Realtime, socket-fed state (Phase 2 §8) — deliberately separate from
// TanStack Query's server-state cache, since this changes multiple times per
// second during active bidding and is pushed, not pulled.
export const useLiveAuctionStore = create((set) => ({
  currentPlayer: null,
  timerSeconds: null,
  totalSeconds: null, // the timer's starting duration — used for the countdown ring's progress fraction
  lastBid: null,
  lastResult: null, // { outcome: 'sold' | 'unsold', player }
  auctionEnded: false,
  waitingForPick: false,
  rtmOffer: null, // { playerId, player, rtmTeamId, rtmTeamName, matchedAmount, expiresAt, timerSeconds }

  setPlayerOnBlock: (player, timerSeconds) =>
    set({ currentPlayer: player, timerSeconds, totalSeconds: timerSeconds, lastBid: null, lastResult: null, waitingForPick: false }),

  // Catches a client up on a player that's already on the block when it
  // (re)joins the socket room — e.g. a team leader who joins mid-bid would
  // otherwise see nothing until the next bid/player event fires.
  hydrate: ({ player, lastBid, timerSeconds, totalSeconds }) =>
    set({
      currentPlayer: player,
      lastBid,
      timerSeconds,
      totalSeconds: totalSeconds ?? timerSeconds,
      lastResult: null,
      waitingForPick: false,
    }),

  setBidAccepted: (bid) => set({ lastBid: bid, timerSeconds: bid.timerSeconds, totalSeconds: bid.timerSeconds }),

  setResult: (outcome, player) => set({ lastResult: { outcome, player }, currentPlayer: null }),

  setAuctionEnded: () => set({ auctionEnded: true, currentPlayer: null, timerSeconds: null }),

  // Clears lastResult so PlayerCenterStage shows the "waiting" UI instead of
  // the previous sold/unsold result card when pauseAfterSold is on.
  setWaitingForPick: () => set({ waitingForPick: true, lastResult: null }),

  setRtmOffer: (rtmOffer) =>
    set({
      rtmOffer,
      timerSeconds: rtmOffer?.timerSeconds ?? null,
      totalSeconds: rtmOffer?.timerSeconds ?? null,
    }),

  clearRtmOffer: () => set({ rtmOffer: null }),

  tickTimer: () => set((s) => ({ timerSeconds: s.timerSeconds != null ? Math.max(0, s.timerSeconds - 1) : null })),

  reset: () => set({ currentPlayer: null, timerSeconds: null, totalSeconds: null, lastBid: null, lastResult: null, auctionEnded: false, waitingForPick: false, rtmOffer: null }),
}));
