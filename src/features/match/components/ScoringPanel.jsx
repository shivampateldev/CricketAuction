import { useState } from "react";
import { useLiveMatchStore } from "../../../state/liveMatchStore";
import { matchesApi } from "../../../services/matches";
import { Card } from "../../../components/ui/Card";
import { Input } from "../../../components/ui/Input";
import { Button } from "../../../components/ui/Button";

const RUN_OPTIONS = [0, 1, 2, 3, 4, 6];

// Phone-first scoring controls. The scorer POSTs each action; the server
// broadcasts back to the room (including this client), which updates the store.
export const ScoringPanel = ({ matchId }) => {
  const match = useLiveMatchStore((s) => s.match);
  const innings = useLiveMatchStore((s) => s.innings);
  const [busy, setBusy] = useState(false);
  const [batTeamId, setBatTeamId] = useState("");
  const [striker, setStriker] = useState("");
  const [nonStriker, setNonStriker] = useState("");
  const [bowler, setBowler] = useState("");

  if (!match) return null;

  const completed = match.status === "completed";
  const active = innings && !innings.closed && !completed;

  const run = (fn) => async () => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  const score = (action) => run(() => matchesApi.score(matchId, action));

  if (completed) {
    return (
      <Card className="p-6 text-center">
        <p className="font-bold text-foreground">Match completed</p>
        <p className="mt-1 text-sm text-muted-foreground">{match.resultText || "No further scoring."}</p>
      </Card>
    );
  }

  // No live innings yet → offer to start the next one.
  if (!active) {
    const nextNo = innings?.inningsNo ? 2 : 1;
    // For innings 2, the batting side is whoever bowled in innings 1.
    const forcedBat = nextNo === 2 ? innings?.bowlingTeamId : null;
    const battingTeamId = forcedBat ?? batTeamId;
    return (
      <Card className="flex flex-col gap-3 p-5">
        <p className="text-sm font-semibold text-foreground">Start innings {nextNo}</p>
        {nextNo === 1 ? (
          <div className="flex flex-wrap gap-2">
            {[match.teamA, match.teamB].map((t) => (
              <Button
                key={t.id}
                variant={batTeamId === t.id ? "primary" : "secondary"}
                onClick={() => setBatTeamId(t.id)}
              >
                {t.name} bats
              </Button>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            {(forcedBat === match.teamA?.id ? match.teamA : match.teamB)?.name} will chase.
          </p>
        )}
        <Button
          disabled={busy || !battingTeamId}
          onClick={run(() => matchesApi.startInnings(matchId, nextNo, battingTeamId))}
        >
          {busy ? "Starting…" : `Start innings ${nextNo}`}
        </Button>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-4 p-5">
        <p className="text-sm font-semibold text-foreground">Add a delivery</p>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {RUN_OPTIONS.map((r) => (
            <Button key={r} disabled={busy} className="py-4 text-lg font-bold" onClick={score({ action: "run", runs: r })}>
              {r}
            </Button>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-2">
          <Button variant="destructive" disabled={busy} className="py-3" onClick={score({ action: "wicket" })}>
            Wicket
          </Button>
          <Button variant="secondary" disabled={busy} className="py-3" onClick={score({ action: "extra", kind: "wide" })}>
            Wide
          </Button>
          <Button variant="secondary" disabled={busy} className="py-3" onClick={score({ action: "undo" })}>
            Undo
          </Button>
        </div>
      </Card>

      <Card className="flex flex-col gap-3 p-5">
        <p className="text-sm font-semibold text-foreground">Batsmen &amp; bowler</p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input placeholder="Striker" value={striker} onChange={(e) => setStriker(e.target.value)} />
          <Input placeholder="Non-striker" value={nonStriker} onChange={(e) => setNonStriker(e.target.value)} />
          <Button
            variant="secondary"
            disabled={busy}
            onClick={score({ action: "setBatsmen", striker, nonStriker })}
          >
            Set
          </Button>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input placeholder="Bowler" value={bowler} onChange={(e) => setBowler(e.target.value)} />
          <Button variant="secondary" disabled={busy} onClick={score({ action: "setBowler", bowler })}>
            Set bowler
          </Button>
        </div>
      </Card>

      <Card className="flex flex-wrap items-center justify-between gap-3 p-5">
        {innings.inningsNo === 1 ? (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={run(() => matchesApi.startInnings(matchId, 2, innings.bowlingTeamId))}
          >
            Start 2nd innings
          </Button>
        ) : (
          <span className="text-xs text-muted-foreground">2nd innings in progress</span>
        )}
        <Button variant="destructive" disabled={busy} onClick={run(() => matchesApi.complete(matchId, {}))}>
          Complete match
        </Button>
      </Card>
    </div>
  );
};
