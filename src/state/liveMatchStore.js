import { create } from "zustand";

// The open innings, if any — otherwise the most recent one (for a finished match).
const currentInningsOf = (match) => {
  const innings = match?.innings ?? [];
  return [...innings].reverse().find((i) => !i.closed) ?? innings[innings.length - 1] ?? null;
};

// Realtime match state fed by the match:{id} socket room (2.0 Phase C1),
// separate from TanStack Query — the scoreboard changes several times a minute.
export const useLiveMatchStore = create((set) => ({
  match: null,
  innings: null,

  hydrate: (match) => set({ match, innings: currentInningsOf(match) }),
  setScore: (innings) => set({ innings }),
  setInningsStarted: (innings) =>
    set((s) => ({ innings, match: s.match ? { ...s.match, status: "live" } : s.match })),
  setStatus: (status) => set((s) => ({ match: s.match ? { ...s.match, status } : s.match })),
  setCompleted: ({ winnerTeamId, resultText }) =>
    set((s) => ({ match: s.match ? { ...s.match, status: "completed", winnerTeamId, resultText } : s.match })),

  reset: () => set({ match: null, innings: null }),
}));
