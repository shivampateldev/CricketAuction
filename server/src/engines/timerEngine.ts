// Server-authoritative per-auction countdown (Phase 1 §3.5: the server owns the
// single countdown; clients only render a value periodically synced to it).
//
// Implemented as an in-process timer keyed by auctionId. This is a deliberate
// Phase-1-scope simplification: it is correct as long as a given live auction's
// timer is owned by exactly one server process. The documented production
// upgrade path (Phase 3 §10) is a Redis-TTL-backed scheduler so the timer
// survives a process restart/horizontal scale-out — swapping the internals of
// this module is all that would take, since callers only see start/reset/clear.
interface TimerState {
  expiresAt: number;
  handle: ReturnType<typeof setTimeout>;
  durationSeconds: number;
}

const timers = new Map<string, TimerState>();

export const timerEngine = {
  start(auctionId: string, seconds: number, onExpire: () => void) {
    this.clear(auctionId);
    const handle = setTimeout(() => {
      timers.delete(auctionId);
      onExpire();
    }, seconds * 1000);
    timers.set(auctionId, { expiresAt: Date.now() + seconds * 1000, handle, durationSeconds: seconds });
  },

  // Lets callers reuse the auction's configured timer length (e.g. per-bid
  // reset) without a DB round-trip back to the auction's rules JSON.
  getDuration(auctionId: string): number | undefined {
    return timers.get(auctionId)?.durationSeconds;
  },

  reset(auctionId: string, seconds: number, onExpire: () => void) {
    this.start(auctionId, seconds, onExpire);
  },

  clear(auctionId: string) {
    const existing = timers.get(auctionId);
    if (existing) {
      clearTimeout(existing.handle);
      timers.delete(auctionId);
    }
  },

  remainingSeconds(auctionId: string): number | null {
    const existing = timers.get(auctionId);
    if (!existing) return null;
    return Math.max(0, Math.round((existing.expiresAt - Date.now()) / 1000));
  },
};
