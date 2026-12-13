import { Card, Badge } from "../../../components/ui/Card";

const STATUS_TONE = { scheduled: "muted", live: "success", completed: "primary", abandoned: "warning" };

// Read-only scoreboard, shared by the viewer page and the scorer page.
export const LiveScoreboard = ({ match, innings }) => {
  if (!match) return null;

  const teamName = (id) => (id === match.teamA?.id ? match.teamA?.name : match.teamB?.name) ?? "—";
  const { status } = match;

  if (!innings || status === "scheduled") {
    return (
      <Card className="flex flex-col items-center gap-2 p-8 text-center animate-float-in">
        <Badge tone={STATUS_TONE[status] ?? "muted"}>{status}</Badge>
        <h2 className="text-2xl font-extrabold text-foreground">
          {match.teamA?.name} <span className="text-muted-foreground">vs</span> {match.teamB?.name}
        </h2>
        <p className="text-sm text-muted-foreground">Waiting for the innings to start…</p>
      </Card>
    );
  }

  const overs = `${innings.oversCompleted}.${innings.ballsThisOver}`;
  const toWin = innings.target != null ? Math.max(0, innings.target - innings.runs) : null;

  return (
    <Card className="flex flex-col items-center gap-3 p-8 text-center animate-float-in">
      <div className="flex w-full items-center justify-between text-xs uppercase tracking-widest text-muted-foreground">
        <span>{match.teamA?.name} v {match.teamB?.name}</span>
        <span>{status === "completed" ? "Result" : `Innings ${innings.inningsNo}`}</span>
      </div>

      <p className="text-sm font-bold text-foreground">{teamName(innings.battingTeamId)} batting</p>
      <span className="text-6xl font-extrabold tabular-nums text-primary">
        {innings.runs}/{innings.wickets}
      </span>
      <p className="text-lg font-semibold text-foreground">Overs {overs}</p>

      {innings.target != null && status !== "completed" && (
        <p className="clay-inset bg-muted rounded-xl px-4 py-2 text-sm font-semibold text-foreground">
          Target {innings.target} · need {toWin} to win
        </p>
      )}

      {(innings.strikerName || innings.nonStrikerName || innings.bowlerName) && (
        <div className="mt-1 flex flex-col gap-0.5 text-sm text-muted-foreground">
          {(innings.strikerName || innings.nonStrikerName) && (
            <p>🏏 {innings.strikerName ?? "—"}{innings.nonStrikerName ? ` & ${innings.nonStrikerName}` : ""}</p>
          )}
          {innings.bowlerName && <p>🎯 {innings.bowlerName}</p>}
        </div>
      )}

      {status === "completed" && (
        <div className="clay-inset bg-success/10 mt-1 rounded-xl px-4 py-2">
          <p className="font-bold text-success">{match.resultText || "Match complete"}</p>
        </div>
      )}
    </Card>
  );
};
