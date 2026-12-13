import { useParams } from "react-router-dom";
import { useMatchSocket } from "../hooks/useMatchSocket";
import { useLiveMatchStore } from "../state/liveMatchStore";
import { FlowPageShell } from "../components/layout/FlowPageShell";
import { LiveScoreboard } from "../features/match/components/LiveScoreboard";
import { Spinner } from "../components/ui/Spinner";

// Public live scoreboard — anyone in the event can watch a match update in real time.
export const MatchLivePage = () => {
  const { matchId } = useParams();
  useMatchSocket(matchId);
  const match = useLiveMatchStore((s) => s.match);
  const innings = useLiveMatchStore((s) => s.innings);

  return (
    <FlowPageShell title="Live Match" subtitle="Real-time scoreboard" maxWidth="max-w-lg">
      {match ? <LiveScoreboard match={match} innings={innings} /> : <Spinner />}
    </FlowPageShell>
  );
};
