import { matchRepository } from "./match.repository";
import { authRepository } from "../auth/auth.repository";
import { scoreEngine, ScoreAction, InningsState } from "../../engines/scoreEngine";
import { realtimeEngine } from "../../engines/realtimeEngine";
import { MATCH_STATUS } from "../../constants/matchStatus";
import { NotFoundError, AuthorizationError, ConflictError } from "../../utils/errors";

// Structural changes (assign scorer, toss) are organizer-only.
const assertOrganizer = async (matchId: string, userId: string) => {
  const match = await matchRepository.findById(matchId);
  if (!match) throw new NotFoundError("Match not found");
  if (match.tournament.auction.adminId !== userId) {
    throw new AuthorizationError("Only the organizer can do this");
  }
  return match;
};

// Scoring is allowed for the organizer OR the assigned scorer (2.0 Phase C2).
const assertCanScore = async (matchId: string, userId: string) => {
  const match = await matchRepository.findById(matchId);
  if (!match) throw new NotFoundError("Match not found");
  const isOrganizer = match.tournament.auction.adminId === userId;
  const isScorer = match.scorerId === userId;
  if (!isOrganizer && !isScorer) {
    throw new AuthorizationError("You are not allowed to score this match");
  }
  return match;
};

const teamNameFrom = (match: { teamA: { id: string; name: string }; teamB: { id: string; name: string } }, id: string | null) =>
  id === match.teamA.id ? match.teamA.name : id === match.teamB.id ? match.teamB.name : "";

// Derives winner + human result from the two innings when the organizer/scorer
// doesn't supply one explicitly.
const computeResult = (
  match: { teamA: { id: string; name: string }; teamB: { id: string; name: string } },
  i1?: { runs: number; battingTeamId: string },
  i2?: { runs: number; wickets: number; battingTeamId: string },
): { winnerTeamId: string | null; resultText: string | null } => {
  if (!i1 || !i2) return { winnerTeamId: null, resultText: null };
  const firstRuns = i1.runs;
  const target = firstRuns + 1;
  if (i2.runs >= target) {
    const wktsLeft = 10 - i2.wickets;
    return {
      winnerTeamId: i2.battingTeamId,
      resultText: `${teamNameFrom(match, i2.battingTeamId)} won by ${wktsLeft} wicket${wktsLeft === 1 ? "" : "s"}`,
    };
  }
  if (i2.runs === firstRuns) {
    return { winnerTeamId: null, resultText: "Match tied" };
  }
  const margin = firstRuns - i2.runs;
  return {
    winnerTeamId: i1.battingTeamId,
    resultText: `${teamNameFrom(match, i1.battingTeamId)} won by ${margin} run${margin === 1 ? "" : "s"}`,
  };
};

export const matchService = {
  async snapshot(matchId: string) {
    const match = await matchRepository.findById(matchId);
    if (!match) throw new NotFoundError("Match not found");
    return match;
  },

  listAssigned: (userId: string) => matchRepository.findByScorer(userId),

  async update(matchId: string, adminId: string, data: Record<string, unknown>) {
    await assertOrganizer(matchId, adminId);
    const updated = await matchRepository.update(matchId, data);
    realtimeEngine.broadcastMatch(matchId, "match:status", { matchId, status: updated.status });
    return updated;
  },

  async assignScorer(matchId: string, adminId: string, email: string) {
    await assertOrganizer(matchId, adminId);
    const user = await authRepository.findByEmail(email);
    if (!user) throw new NotFoundError("No user with that email");
    return matchRepository.update(matchId, { scorerId: user.id });
  },

  async startInnings(matchId: string, adminId: string, inningsNo: number, battingTeamId: string) {
    const match = await assertCanScore(matchId, adminId);
    if (battingTeamId !== match.teamAId && battingTeamId !== match.teamBId) {
      throw new ConflictError("Batting team must be one of the two match teams");
    }
    const existing = await matchRepository.findInnings(matchId, inningsNo);
    if (existing) throw new ConflictError("That innings has already started");

    const bowlingTeamId = battingTeamId === match.teamAId ? match.teamBId : match.teamAId;

    // The 2nd-innings target is the 1st-innings total + 1.
    let target: number | undefined;
    if (inningsNo === 2) {
      const first = await matchRepository.findInnings(matchId, 1);
      if (first) target = first.runs + 1;
    }

    // Close any still-open innings when a new one begins.
    const open = await matchRepository.currentInnings(matchId);
    if (open && open.inningsNo !== inningsNo) {
      await matchRepository.updateInnings(open.id, { closed: true });
    }

    const innings = await matchRepository.createInnings({ matchId, inningsNo, battingTeamId, bowlingTeamId, target });

    await matchRepository.update(matchId, {
      status: MATCH_STATUS.LIVE,
      ...(inningsNo === 1 ? { battingFirstTeamId: battingTeamId } : {}),
    });

    realtimeEngine.broadcastMatch(matchId, "innings:started", { matchId, innings });
    realtimeEngine.broadcastMatch(matchId, "match:status", { matchId, status: MATCH_STATUS.LIVE });
    return innings;
  },

  async applyScore(matchId: string, adminId: string, action: ScoreAction) {
    await assertCanScore(matchId, adminId);
    const innings = await matchRepository.currentInnings(matchId);
    if (!innings) throw new ConflictError("No innings is currently in progress");

    const state: InningsState = {
      runs: innings.runs,
      wickets: innings.wickets,
      oversCompleted: innings.oversCompleted,
      ballsThisOver: innings.ballsThisOver,
      target: innings.target,
      strikerName: innings.strikerName,
      nonStrikerName: innings.nonStrikerName,
      bowlerName: innings.bowlerName,
      actionLog: Array.isArray(innings.actionLog) ? (innings.actionLog as unknown as InningsState["actionLog"]) : [],
    };

    const next = scoreEngine.apply(state, action);

    const updated = await matchRepository.updateInnings(innings.id, {
      runs: next.runs,
      wickets: next.wickets,
      oversCompleted: next.oversCompleted,
      ballsThisOver: next.ballsThisOver,
      strikerName: next.strikerName,
      nonStrikerName: next.nonStrikerName,
      bowlerName: next.bowlerName,
      actionLog: next.actionLog,
    });

    realtimeEngine.broadcastMatch(matchId, "score:update", { matchId, innings: updated });
    return updated;
  },

  async complete(matchId: string, adminId: string, input: { winnerTeamId?: string; resultText?: string }) {
    const match = await assertCanScore(matchId, adminId);

    // Use an explicit result if given, otherwise derive it from the two innings.
    let winnerTeamId = input.winnerTeamId ?? null;
    let resultText = input.resultText ?? null;
    if (!winnerTeamId && !resultText) {
      const i1 = match.innings.find((i) => i.inningsNo === 1);
      const i2 = match.innings.find((i) => i.inningsNo === 2);
      const derived = computeResult(match, i1, i2);
      winnerTeamId = derived.winnerTeamId;
      resultText = derived.resultText;
    }

    const updated = await matchRepository.update(matchId, {
      status: MATCH_STATUS.COMPLETED,
      winnerTeamId,
      resultText,
    });
    const open = await matchRepository.currentInnings(matchId);
    if (open) await matchRepository.updateInnings(open.id, { closed: true });

    realtimeEngine.broadcastMatch(matchId, "match:completed", {
      matchId,
      winnerTeamId: updated.winnerTeamId,
      resultText: updated.resultText,
    });
    return updated;
  },
};
