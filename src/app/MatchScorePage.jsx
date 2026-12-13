import { useParams } from "react-router-dom";
import { useMatchSocket } from "../hooks/useMatchSocket";
import { useLiveMatchStore } from "../state/liveMatchStore";
import { FlowPageShell } from "../components/layout/FlowPageShell";
import { LiveScoreboard } from "../features/match/components/LiveScoreboard";
import { ScoringPanel } from "../features/match/components/ScoringPanel";
import { Spinner } from "../components/ui/Spinner";

// The scorer's console — live scoreboard preview + the scoring controls.
export const MatchScorePage = () => {
  const { matchId } = useParams();
  useMatchSocket(matchId);
  const match = useLiveMatchStore((s) => s.match);
  const innings = useLiveMatchStore((s) => s.innings);

  return (
    <FlowPageShell title="Score Match" subtitle="Update the live scoreboard — everyone watching sees it instantly." maxWidth="max-w-lg">
      {match ? (
        <div className="flex flex-col gap-5">
          <LiveScoreboard match={match} innings={innings} />
          <ScoringPanel matchId={matchId} />
        </div>
      ) : (
        <Spinner />
      )}
    </FlowPageShell>
  );
};
