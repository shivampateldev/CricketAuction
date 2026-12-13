// Pure innings-scoring logic (2.0 Phase C1). No I/O — trivially unit-testable,
// mirroring bidEngine/budgetEngine. Given the current innings state + a semantic
// action, returns the new state. v1 is scoreboard-only (no ball-by-ball log);
// strike rotation is left to the scorer via setBatsmen.

export interface ScoreAction {
  action: "run" | "wicket" | "extra" | "undo" | "setBatsmen" | "setBowler";
  runs?: number;
  kind?: "wide" | "noball" | "bye" | "legbye";
  striker?: string;
  nonStriker?: string;
  bowler?: string;
}

// A snapshot of just the numeric state, pushed before each scoring action so
// "undo" can restore it exactly.
interface Snapshot {
  runs: number;
  wickets: number;
  oversCompleted: number;
  ballsThisOver: number;
}

export interface InningsState {
  runs: number;
  wickets: number;
  oversCompleted: number;
  ballsThisOver: number;
  target: number | null;
  strikerName: string | null;
  nonStrikerName: string | null;
  bowlerName: string | null;
  actionLog: Snapshot[];
}

const MAX_UNDO = 40;
const BALLS_PER_OVER = 6;

const countBall = (s: InningsState) => {
  s.ballsThisOver += 1;
  if (s.ballsThisOver >= BALLS_PER_OVER) {
    s.oversCompleted += 1;
    s.ballsThisOver = 0;
  }
};

const pushUndo = (s: InningsState) => {
  s.actionLog.push({
    runs: s.runs,
    wickets: s.wickets,
    oversCompleted: s.oversCompleted,
    ballsThisOver: s.ballsThisOver,
  });
  if (s.actionLog.length > MAX_UNDO) s.actionLog.shift();
};

export const scoreEngine = {
  apply(state: InningsState, action: ScoreAction): InningsState {
    // Shallow copy (+ fresh actionLog) so the caller's object isn't mutated.
    const s: InningsState = { ...state, actionLog: [...(state.actionLog ?? [])] };

    switch (action.action) {
      case "run": {
        pushUndo(s);
        s.runs += Math.max(0, Math.min(6, action.runs ?? 0));
        countBall(s);
        break;
      }
      case "wicket": {
        pushUndo(s);
        s.wickets = Math.min(10, s.wickets + 1);
        countBall(s);
        break;
      }
      case "extra": {
        // Wide / no-ball: one run, and it does NOT count as a legal ball.
        pushUndo(s);
        s.runs += 1;
        break;
      }
      case "undo": {
        const prev = s.actionLog.pop();
        if (prev) {
          s.runs = prev.runs;
          s.wickets = prev.wickets;
          s.oversCompleted = prev.oversCompleted;
          s.ballsThisOver = prev.ballsThisOver;
        }
        break;
      }
      case "setBatsmen": {
        if (action.striker !== undefined) s.strikerName = action.striker || null;
        if (action.nonStriker !== undefined) s.nonStrikerName = action.nonStriker || null;
        break;
      }
      case "setBowler": {
        if (action.bowler !== undefined) s.bowlerName = action.bowler || null;
        break;
      }
    }
    return s;
  },
};
